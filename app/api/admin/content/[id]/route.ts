/**
 * Admin Content Detail API Route
 * GET /api/admin/content/[id] - Get single content with segments
 * PUT /api/admin/content/[id] - Update content and segments
 * DELETE /api/admin/content/[id] - Soft delete content
 */

import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { summaryReadingSeconds } from "@/lib/summary-reading-time";
import { verifyAdminSession } from "@/lib/admin/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";
import type { Database } from "@/types/database";
import {
    apiError,
    getRequestId,
    isSupabaseNotFoundError,
    isUniqueConstraintViolation,
    logApiError,
} from "@/lib/server/api";
import { rateLimit } from "@/lib/server/rate-limit";
import {
    getVerifiedContentIssues,
    shouldInvalidateContentEmbedding,
} from "@/lib/server/admin-content-publish";
import { getAdminAiReadinessMap } from "@/lib/server/admin-ai-readiness";
import { isAutomaticNarrationOnPublishEnabled } from "@/lib/server/narration-policy";
import { processNextNarrationJob } from "@/lib/server/narration-processor";
import { queueNarrationJobIfEligible } from "@/lib/server/narration-queue";
import { processNextStoryImageJob } from "@/lib/server/story-image-processor";
import { requestStoryImageGeneration } from "@/lib/server/story-image-queue";
import {
    getSeriesSlugsByIds,
    revalidateContentDeleted,
    revalidateContentUpdated,
} from "@/lib/server/revalidation";

export const maxDuration = 300;

type QuickModeValue = {
    hook?: string | null;
    big_idea?: string | null;
    key_takeaways?: string[] | null;
} | null | undefined;

type NarrationComparableSegment = {
    id?: string;
    order_index: number;
    title?: string | null;
    markdown_body?: string | null;
    start_time_sec?: number | null;
    end_time_sec?: number | null;
};

function validateSeriesAssignment(
    value: { series_id?: string | null; series_order?: number | null },
    ctx: z.RefinementCtx
) {
    const hasSeriesId = value.series_id !== undefined && value.series_id !== null;
    const hasSeriesOrder = value.series_order !== undefined && value.series_order !== null;

    if (hasSeriesId && !hasSeriesOrder) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["series_order"],
            message: "Series order is required when a series is selected",
        });
    }

    if (!hasSeriesId && hasSeriesOrder) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["series_id"],
            message: "Series selection is required when a series order is set",
        });
    }
}

function validateSegmentTimingRanges(
    value: { segments?: Array<{ start_time_sec?: number | null; end_time_sec?: number | null }> },
    ctx: z.RefinementCtx
) {
    value.segments?.forEach((segment, index) => {
        const hasStart = typeof segment.start_time_sec === "number";
        const hasEnd = typeof segment.end_time_sec === "number";

        if (hasStart !== hasEnd) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["segments", index, hasStart ? "end_time_sec" : "start_time_sec"],
                message: "Start and end times must be provided together.",
            });
        }

        if (typeof segment.start_time_sec === "number" && segment.start_time_sec < 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["segments", index, "start_time_sec"],
                message: "Start time must be zero or greater.",
            });
        }

        if (typeof segment.end_time_sec === "number" && segment.end_time_sec < 0) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["segments", index, "end_time_sec"],
                message: "End time must be zero or greater.",
            });
        }

        if (
            typeof segment.start_time_sec === "number"
            && typeof segment.end_time_sec === "number"
            && segment.end_time_sec <= segment.start_time_sec
        ) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["segments", index, "end_time_sec"],
                message: "End time must be greater than start time.",
            });
        }
    });
}

function buildNarrationStateForAudioUrl(audioUrl: string | null | undefined) {
    if (audioUrl) {
        return {
            narration_status: "ready",
            narration_error: null,
            narration_requested_at: null,
            narration_started_at: null,
            narration_completed_at: new Date().toISOString(),
        } as const;
    }

    return {
        narration_status: "idle",
        narration_error: null,
        narration_requested_at: null,
        narration_started_at: null,
        narration_completed_at: null,
    } as const;
}

function normalizeAudioUrl(audioUrl: string | null | undefined) {
    return audioUrl?.trim() || null;
}

function isHighlightedSegmentRemovalBlocked(error: unknown) {
    if (!error || typeof error !== "object") {
        return false;
    }

    const databaseError = error as { code?: unknown; message?: unknown };
    return databaseError.code === "P0001"
        && databaseError.message === "DB002_HIGHLIGHTED_SEGMENT_REMOVAL";
}

function buildStaleNarrationStateForExistingAudio(audioUrl: string | null | undefined) {
    if (!audioUrl) {
        return null;
    }

    return {
        narration_status: "stale",
        narration_error: null,
        narration_requested_at: null,
        narration_started_at: null,
    } as const;
}

function normalizeNarrationSegmentForComparison(segment: NarrationComparableSegment) {
    return {
        order_index: segment.order_index,
        title: (segment.title ?? "").trim(),
        markdown_body: (segment.markdown_body ?? "").trim(),
    };
}

function haveNarrationSegmentsChanged(
    currentSegments: NarrationComparableSegment[],
    nextSegments: NarrationComparableSegment[]
) {
    const normalizedCurrent = [...currentSegments]
        .map(normalizeNarrationSegmentForComparison)
        .sort((a, b) => a.order_index - b.order_index);
    const normalizedNext = [...nextSegments]
        .map(normalizeNarrationSegmentForComparison)
        .sort((a, b) => a.order_index - b.order_index);

    if (normalizedCurrent.length !== normalizedNext.length) {
        return true;
    }

    return normalizedCurrent.some((segment, index) => {
        const nextSegment = normalizedNext[index];
        return (
            segment.order_index !== nextSegment.order_index
            || segment.title !== nextSegment.title
            || segment.markdown_body !== nextSegment.markdown_body
        );
    });
}

function mergeNarrationSegmentTimings(
    currentSegments: NarrationComparableSegment[],
    nextSegments: Array<{
        id?: string;
        order_index: number;
        title?: string | null;
        markdown_body: string;
        start_time_sec?: number | null;
        end_time_sec?: number | null;
    }>,
    clearTimings: boolean
) {
    const currentById = new Map(
        currentSegments
            .filter((segment): segment is NarrationComparableSegment & { id: string } => typeof segment.id === "string")
            .map((segment) => [segment.id, segment])
    );

    return nextSegments.map((segment) => {
        const currentSegment = segment.id ? currentById.get(segment.id) : null;

        return {
            ...segment,
            start_time_sec: clearTimings
                ? null
                : segment.start_time_sec ?? currentSegment?.start_time_sec ?? null,
            end_time_sec: clearTimings
                ? null
                : segment.end_time_sec ?? currentSegment?.end_time_sec ?? null,
        };
    });
}

// Zod schema for updating content
const UpdateContentSchema = z.object({
    source_updated_at: z.string().datetime({ offset: true }),
    title: z.string().trim().min(1).max(300).optional(),
    author: z.string().optional().nullable(),
    type: z.enum(["podcast", "book", "article", "video"]).optional(),
    category: z.string().trim().max(120).optional().nullable(),
    source_url: z.string().url().optional().nullable().or(z.literal("")),
    cover_image_url: z.string().url().optional().nullable().or(z.literal("")),
    hero_image_url: z.string().url().optional().nullable().or(z.literal("")),
    audio_url: z.string().url().optional().nullable().or(z.literal("")),
    // Accept older clients, but never trust a caller-supplied estimate.
    duration_seconds: z.number().int().positive().optional().nullable(),
    status: z.enum(["draft", "verified"]).optional(),
    is_featured: z.boolean().optional(),
    quick_mode_json: z.object({
        hook: z.string(),
        big_idea: z.string(),
        key_takeaways: z.array(z.string()),
    }).optional().nullable(),
    series_id: z.guid().optional().nullable(),
    series_order: z.number().int().positive().optional().nullable(),
    segments: z.array(z.object({
        id: z.guid().optional(), // Existing segment ID for update
        order_index: z.number().int().nonnegative(),
        title: z.string().optional().nullable(),
        markdown_body: z.string(),
        start_time_sec: z.number().int().optional().nullable(),
        end_time_sec: z.number().int().optional().nullable(),
    })).optional(),
    artifacts: z.array(z.object({
        id: z.guid().optional(),
        type: z.literal("checklist"),
        payload_schema: z.object({
            title: z.string(),
            items: z.array(z.object({
                id: z.string(),
                label: z.string(),
                mandatory: z.boolean(),
            })),
        }),
    })).optional(),
}).superRefine(validateSeriesAssignment).superRefine(validateSegmentTimingRanges);

interface RouteParams {
    params: Promise<{ id: string }>;
}

const ContentIdSchema = z.guid();

export async function GET(request: NextRequest, { params }: RouteParams) {
    const requestId = getRequestId();
    const { id } = await params;
    if (!ContentIdSchema.safeParse(id).success) {
        return apiError("VALIDATION_ERROR", "Invalid content ID", 400, requestId);
    }

    // Rate limit: 20 requests per 60 seconds per IP
    const rl = await rateLimit(request, { limit: 20, windowMs: 60_000 });
    if (!rl.success) {
        return NextResponse.json(
            { error: { code: "RATE_LIMITED", message: "Too many requests." } },
            { status: 429, headers: { "Retry-After": String(Math.ceil((rl.retryAfterMs ?? 60_000) / 1000)) } }
        );
    }

    // Verify admin session
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
        return apiError("UNAUTHORIZED", "Not authenticated", 401, requestId);
    }

    try {
        const supabase = getAdminClient();

        // Fetch content item with segments and artifacts
        const { data: contentItem, error: contentError } = await supabase
            .from("content_item")
            .select(`
                *,
                segments:segment(id, order_index, title, markdown_body, start_time_sec, end_time_sec),
                artifacts:artifact(id, type, payload_schema)
            `)
            .eq("id", id)
            .order("order_index", { referencedTable: "segment" })
            .single();

        if (contentError) {
            if (isSupabaseNotFoundError(contentError)) {
                return apiError("NOT_FOUND", "Content not found", 404, requestId);
            }
            throw contentError;
        }

        const aiReadinessById = await getAdminAiReadinessMap(supabase as any, [{
            id: contentItem.id,
            status: contentItem.status,
            embedding: contentItem.embedding,
        }]);

        return NextResponse.json({
            success: true,
            data: {
                ...contentItem,
                ai_readiness: aiReadinessById[contentItem.id],
            },
        });
    } catch (error) {
        logApiError({
            requestId,
            route: "/api/admin/content/[id]",
            message: "Error fetching content",
            error,
        });
        return apiError("INTERNAL_ERROR", "Failed to fetch content", 500, requestId);
    }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
    const requestId = getRequestId();
    const { id } = await params;
    if (!ContentIdSchema.safeParse(id).success) {
        return apiError("VALIDATION_ERROR", "Invalid content ID", 400, requestId);
    }

    // Rate limit: 10 requests per 60 seconds per IP
    const rl = await rateLimit(request, { limit: 10, windowMs: 60_000 });
    if (!rl.success) {
        return NextResponse.json(
            { error: { code: "RATE_LIMITED", message: "Too many requests." } },
            { status: 429, headers: { "Retry-After": String(Math.ceil((rl.retryAfterMs ?? 60_000) / 1000)) } }
        );
    }

    // Verify admin session
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
        return apiError("UNAUTHORIZED", "Not authenticated", 401, requestId);
    }

    try {
        let body: unknown;
        try {
            body = await request.json();
        } catch (error) {
            logApiError({
                requestId,
                route: "/api/admin/content/[id]",
                message: "Invalid JSON body for content update",
                error,
            });
            return apiError("INVALID_JSON", "Invalid request body", 400, requestId);
        }
        const parsed = UpdateContentSchema.safeParse(body);

        if (!parsed.success) {
            return apiError("VALIDATION_ERROR", "Invalid request", 400, requestId, parsed.error.issues);
        }

        const { segments, artifacts, source_updated_at, ...contentData } = parsed.data;
        const supabase = getAdminClient();
        const { data: existingContent, error: existingContentError } = await supabase
            .from("content_item")
            .select("series_id, status, title, author, type, category, cover_image_url, quick_mode_json, audio_url, narration_status")
            .eq("id", id)
            .single();

        if (existingContentError) {
            if (isSupabaseNotFoundError(existingContentError)) {
                return apiError("NOT_FOUND", "Content not found", 404, requestId);
            }

            throw existingContentError;
        }

        const currentStatus = existingContent?.status === "verified" ? "verified" : "draft";
        const nextStatus = contentData.status ?? currentStatus;
        const existingQuickMode = existingContent?.quick_mode_json as QuickModeValue;
        // Keep stored metadata that is outside the editable quick-mode schema.
        // Published text changes still reach the database's version guard.
        const nextQuickMode = contentData.quick_mode_json
            ? { ...existingQuickMode, ...contentData.quick_mode_json }
            : contentData.quick_mode_json;
        const existingAudioUrl = normalizeAudioUrl(existingContent?.audio_url);
        const nextAudioUrl = contentData.audio_url !== undefined ? normalizeAudioUrl(contentData.audio_url) : undefined;
        const isManualAudioOverride = nextAudioUrl !== undefined && nextAudioUrl !== existingAudioUrl;
        const shouldTrackNarrationFreshness = currentStatus === "verified" || nextStatus === "verified";
        const shouldAutoQueueNarration = isAutomaticNarrationOnPublishEnabled()
            && currentStatus === "draft"
            && nextStatus === "verified";
        const shouldCheckNarrationStale = Boolean(
            shouldTrackNarrationFreshness
            && existingAudioUrl
            && !isManualAudioOverride
            && segments !== undefined
        );
        let existingNarrationSegments: NarrationComparableSegment[] | null = null;

        let effectiveSegments: Array<{ markdown_body?: string | null }> | null = segments ?? null;
        if (nextStatus === "verified" && effectiveSegments === null) {
            const { data: existingSegments, error: segmentFetchError } = await supabase
                .from("segment")
                .select("order_index, title, markdown_body, deleted_at")
                .eq("item_id", id);

            if (segmentFetchError) {
                throw segmentFetchError;
            }

            effectiveSegments = (existingSegments ?? []).filter(segment => segment.deleted_at == null);
        }

        if (segments !== undefined && (shouldTrackNarrationFreshness || isManualAudioOverride)) {
            const { data: existingSegments, error: segmentFetchError } = await supabase
                .from("segment")
                .select("id, order_index, title, markdown_body, start_time_sec, end_time_sec")
                .eq("item_id", id)
                .order("order_index", { ascending: true });

            if (segmentFetchError) {
                throw segmentFetchError;
            }

            existingNarrationSegments = existingSegments ?? [];
        }

        const narrationSegmentsChanged = Boolean(
            shouldCheckNarrationStale
            && existingNarrationSegments
            && segments
            && haveNarrationSegmentsChanged(existingNarrationSegments, segments)
        );
        const shouldClearSegmentTimings = Boolean(isManualAudioOverride || narrationSegmentsChanged);
        const segmentsForPersistence = segments && existingNarrationSegments
            ? mergeNarrationSegmentTimings(existingNarrationSegments, segments, shouldClearSegmentTimings)
            : segments;

        const verificationIssues = getVerifiedContentIssues({
            status: nextStatus,
            cover_image_url: contentData.cover_image_url !== undefined
                ? contentData.cover_image_url
                : existingContent?.cover_image_url,
            category: contentData.category !== undefined
                ? contentData.category
                : existingContent?.category,
            quick_mode_json: contentData.quick_mode_json !== undefined
                ? contentData.quick_mode_json
                : existingQuickMode,
            segments: effectiveSegments,
        });

        if (verificationIssues.length > 0) {
            return apiError(
                "VALIDATION_ERROR",
                "Verified content is missing required publish fields",
                400,
                requestId,
                verificationIssues
            );
        }

        const contentPatch: Record<string, Json | undefined> = {};
        if (contentData.title !== undefined) contentPatch.title = contentData.title;
        if (contentData.author !== undefined) contentPatch.author = contentData.author;
        if (contentData.type !== undefined) contentPatch.type = contentData.type;
        if (contentData.category !== undefined) contentPatch.category = contentData.category;
        if (contentData.source_url !== undefined) contentPatch.source_url = contentData.source_url;
        if (contentData.cover_image_url !== undefined) contentPatch.cover_image_url = contentData.cover_image_url;
        if (contentData.hero_image_url !== undefined) contentPatch.hero_image_url = contentData.hero_image_url;
        if (isManualAudioOverride) {
            contentPatch.audio_url = nextAudioUrl;
            const manualNarrationState = buildNarrationStateForAudioUrl(nextAudioUrl);
            contentPatch.narration_status = manualNarrationState.narration_status;
            contentPatch.narration_error = manualNarrationState.narration_error;
            contentPatch.narration_requested_at = manualNarrationState.narration_requested_at;
            contentPatch.narration_started_at = manualNarrationState.narration_started_at;
            contentPatch.narration_completed_at = manualNarrationState.narration_completed_at;
        }
        if (narrationSegmentsChanged) {
            const staleNarrationState = buildStaleNarrationStateForExistingAudio(existingContent?.audio_url);
            if (staleNarrationState) {
                contentPatch.narration_status = staleNarrationState.narration_status;
                contentPatch.narration_error = staleNarrationState.narration_error;
                contentPatch.narration_requested_at = staleNarrationState.narration_requested_at;
                contentPatch.narration_started_at = staleNarrationState.narration_started_at;
            }
        }
        // An omitted draft section list is a partial update. An explicit [] clears the estimate.
        if (effectiveSegments !== null) contentPatch.duration_seconds = summaryReadingSeconds(effectiveSegments);
        if (contentData.status !== undefined) contentPatch.status = contentData.status;
        if (contentData.is_featured !== undefined) contentPatch.is_featured = contentData.is_featured;
        if (nextQuickMode !== undefined) contentPatch.quick_mode_json = nextQuickMode;
        if (contentData.series_id !== undefined) contentPatch.series_id = contentData.series_id;
        if (contentData.series_order !== undefined) contentPatch.series_order = contentData.series_order;
        if (contentData.series_id === null && contentData.series_order === undefined) {
            contentPatch.series_order = null;
        }

        const artifactPayload = artifacts?.map((artifact) => ({
            type: artifact.type,
            payload_schema: artifact.payload_schema,
            version: "1.0.0",
        }));

        const rpcArgs: Database["public"]["Functions"]["admin_save_content_revision"]["Args"] = {
            p_content_id: id,
            p_source_updated_at: source_updated_at,
            p_content_patch: contentPatch as Database["public"]["Functions"]["admin_save_content_revision"]["Args"]["p_content_patch"],
            p_segments: segmentsForPersistence ?? null,
            p_artifacts: artifactPayload ?? null,
        };

        const { data: saveReceipt, error: updateGraphError } = await supabase.rpc("admin_save_content_revision", rpcArgs);

        if (updateGraphError) {
            if (updateGraphError.code === "PT409" || updateGraphError.code === "40001") {
                return apiError("CONFLICT", updateGraphError.message, 409, requestId,
                    z.guid().safeParse(updateGraphError.hint).success ? { draftId: updateGraphError.hint } : { reason: "revision_conflict" });
            }
            if (updateGraphError.hint === "CONTENT_VERSION_REQUIRED" || updateGraphError.hint === "CONTENT_VERSION_PUBLISH_REQUIRED") {
                return apiError("CONFLICT", updateGraphError.hint === "CONTENT_VERSION_REQUIRED"
                    ? "Highlights or notes protect this reading text. Create an updated version before rewriting it. Your changes have not been saved."
                    : "Save this updated version as a draft, then use Publish updated version. Leave its series unassigned until publication.", 409, requestId);
            }

            if (isHighlightedSegmentRemovalBlocked(updateGraphError)) {
                return apiError(
                    "CONFLICT",
                    "This update would remove a segment containing saved highlights. Keep the highlighted segment and try again.",
                    409,
                    requestId,
                    [{
                        path: ["segments"],
                        message: "Highlighted segments cannot be removed without an explicit retention workflow.",
                    }]
                );
            }

            if (isUniqueConstraintViolation(updateGraphError, "idx_content_item_series_order_unique")) {
                return apiError(
                    "VALIDATION_ERROR",
                    "This series order is already used in the selected series",
                    400,
                    requestId,
                    [{ path: ["series_order"], message: "This series order is already used in the selected series" }]
                );
            }

            throw updateGraphError;
        }

        // Keep PostgreSQL's full timestamp precision. A JS Date loses microseconds.
        const saved = saveReceipt as { content_id: string; created_version: boolean; updated_at: string } | null;
        if (saved?.created_version) {
            return NextResponse.json({ success: true, data: { id: saved.content_id, version_draft: true, updated_at: saved.updated_at,
                message: "Revisions saved in a linked draft. The annotated original is preserved." } });
        }

        // Older RPC versions lack the atomic timing reset and revision receipt.
        if (!saved?.updated_at && isManualAudioOverride && !segmentsForPersistence) {
            const { error: clearSegmentTimingError } = await supabase
                .from("segment")
                .update({
                    start_time_sec: null,
                    end_time_sec: null,
                })
                .eq("item_id", id);

            if (clearSegmentTimingError) {
                throw clearSegmentTimingError;
            }
        }

        if (shouldInvalidateContentEmbedding({
            currentStatus,
            nextStatus,
            current: {
                title: existingContent?.title,
                author: existingContent?.author,
                type: existingContent?.type,
                category: existingContent?.category,
                quick_mode_json: existingQuickMode,
            },
            next: {
                title: contentData.title ?? existingContent?.title,
                author: contentData.author !== undefined ? contentData.author : existingContent?.author,
                type: contentData.type ?? existingContent?.type,
                category: contentData.category !== undefined ? contentData.category : existingContent?.category,
                quick_mode_json: contentData.quick_mode_json !== undefined
                    ? contentData.quick_mode_json
                    : existingQuickMode,
            },
        })) {
            const { error: embeddingResetError } = await supabase
                .from("content_item")
                .update({ embedding: null })
                .eq("id", id);

            if (embeddingResetError) {
                throw embeddingResetError;
            }
        }

        const seriesSlugs = await getSeriesSlugsByIds(supabase, [
            existingContent?.series_id,
            contentData.series_id,
        ]);
        revalidateContentUpdated({
            id,
            previousTitle: existingContent?.title,
            nextTitle: contentData.title ?? existingContent?.title,
            seriesSlugs,
        });

        let narrationWarning: string | null = null;
        let storyImageWarning: string | null = null;

        if (shouldAutoQueueNarration) {
            const resultingAudioUrl = isManualAudioOverride ? nextAudioUrl : existingAudioUrl;
            const resultingNarrationRow = {
                audio_url: resultingAudioUrl,
                narration_status: (contentPatch.narration_status as string | undefined) ?? existingContent?.narration_status,
                narration_error: (contentPatch.narration_error as string | undefined) ?? null,
                narration_requested_at: (contentPatch.narration_requested_at as string | undefined) ?? null,
                narration_started_at: (contentPatch.narration_started_at as string | undefined) ?? null,
                narration_completed_at: (contentPatch.narration_completed_at as string | undefined) ?? null,
            };

            try {
                const { queued } = await queueNarrationJobIfEligible({
                    supabase,
                    contentId: id,
                    row: resultingNarrationRow,
                });

                if (queued) {
                    after(async () => {
                        try {
                            await processNextNarrationJob(`${requestId}:background`);
                        } catch (backgroundError) {
                            logApiError({
                                requestId,
                                route: "/api/admin/content/[id]",
                                message: "Background AI narration processor failed after auto-queueing on publish",
                                error: backgroundError,
                            });
                        }
                    });
                }
            } catch (queueError) {
                narrationWarning = "Content was published, but AI narration could not be queued automatically.";
                logApiError({
                    requestId,
                    route: "/api/admin/content/[id]",
                    message: "Failed to auto-queue AI narration after publish",
                    error: queueError,
                });
            }
        }

        if (nextStatus === "verified") {
            try {
                const { queued } = await requestStoryImageGeneration({
                    supabase,
                    contentId: id,
                });

                if (queued) {
                    after(async () => {
                        try {
                            await processNextStoryImageJob(`${requestId}:story-image`);
                        } catch (backgroundError) {
                            logApiError({
                                requestId,
                                route: "/api/admin/content/[id]",
                                message: "Background story image processor failed after content update",
                                error: backgroundError,
                            });
                        }
                    });
                }
            } catch (queueError) {
                storyImageWarning = "Content was updated, but its share image could not be prepared automatically.";
                logApiError({
                    requestId,
                    route: "/api/admin/content/[id]",
                    message: "Failed to queue story image after verified content update",
                    error: queueError,
                });
            }
        }

        return NextResponse.json({
            success: true,
            data: {
                id,
                updated_at: saved?.updated_at,
                message: "Content updated successfully",
                narration_warning: narrationWarning,
                story_image_warning: storyImageWarning,
            },
        });
    } catch (error) {
        logApiError({
            requestId,
            route: "/api/admin/content/[id]",
            message: "Error updating content",
            error,
        });
        return apiError("INTERNAL_ERROR", "Failed to update content", 500, requestId);
    }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
    const requestId = getRequestId();
    const { id } = await params;
    if (!ContentIdSchema.safeParse(id).success) {
        return apiError("VALIDATION_ERROR", "Invalid content ID", 400, requestId);
    }

    // Rate limit: 10 requests per 60 seconds per IP
    const rl = await rateLimit(request, { limit: 10, windowMs: 60_000 });
    if (!rl.success) {
        return NextResponse.json(
            { error: { code: "RATE_LIMITED", message: "Too many requests." } },
            { status: 429, headers: { "Retry-After": String(Math.ceil((rl.retryAfterMs ?? 60_000) / 1000)) } }
        );
    }

    // Verify admin session
    const isAdmin = await verifyAdminSession();
    if (!isAdmin) {
        return apiError("UNAUTHORIZED", "Not authenticated", 401, requestId);
    }

    try {
        const supabase = getAdminClient();
        const { data: existingContent, error: existingContentError } = await supabase
            .from("content_item")
            .select("series_id, title")
            .eq("id", id)
            .single();

        if (existingContentError) {
            if (isSupabaseNotFoundError(existingContentError)) {
                return apiError("NOT_FOUND", "Content not found", 404, requestId);
            }

            throw existingContentError;
        }

        // Soft delete by setting deleted_at
        const { error } = await supabase
            .from("content_item")
            .update({ deleted_at: new Date().toISOString() })
            .eq("id", id);

        if (error) {
            throw error;
        }

        const seriesSlugs = await getSeriesSlugsByIds(supabase, [existingContent?.series_id]);
        revalidateContentDeleted({
            id,
            title: existingContent?.title,
            seriesSlugs,
        });

        return NextResponse.json({
            success: true,
            message: "Content deleted successfully",
        });
    } catch (error) {
        logApiError({
            requestId,
            route: "/api/admin/content/[id]",
            message: "Error deleting content",
            error,
        });
        return apiError("INTERNAL_ERROR", "Failed to delete content", 500, requestId);
    }
}
