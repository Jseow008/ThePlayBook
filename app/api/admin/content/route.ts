/**
 * Admin Content API Route
 * GET /api/admin/content - List all content
 * POST /api/admin/content - Create new content
 */

import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { summaryReadingSeconds } from "@/lib/summary-reading-time";
import { verifyAdminSession } from "@/lib/admin/auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { apiError, getRequestId, isUniqueConstraintViolation, logApiError } from "@/lib/server/api";
import { rateLimit } from "@/lib/server/rate-limit";
import { getVerifiedContentIssues } from "@/lib/server/admin-content-publish";
import { isAutomaticNarrationOnPublishEnabled } from "@/lib/server/narration-policy";
import { processNextNarrationJob } from "@/lib/server/narration-processor";
import { queueNarrationJobIfEligible } from "@/lib/server/narration-queue";
import { processNextStoryImageJob } from "@/lib/server/story-image-processor";
import { requestStoryImageGeneration } from "@/lib/server/story-image-queue";
import {
    ADMIN_CONTENT_SORT_OPTIONS,
    getAdminContentSortOrder,
    normalizeAdminContentSort,
} from "@/lib/admin-content-sort";
import {
    ADMIN_CONTENT_AI_FILTER_OPTIONS,
    ADMIN_CONTENT_VOICE_FILTER_OPTIONS,
} from "@/lib/admin-content-query";
import {
    getAdminAiReadinessFromCounts,
    getAdminAiReadinessMap,
} from "@/lib/server/admin-ai-readiness";
import { escapePostgrestLikeValue } from "@/lib/postgrest-filters";
import {
    getSeriesSlugsByIds,
    revalidateContentCreated,
} from "@/lib/server/revalidation";

export const maxDuration = 300;

const AdminContentListQuerySchema = z.object({
    status: z.enum(["draft", "verified", "deleted"]).optional(),
    type: z.enum(["podcast", "book", "article", "video"]).optional(),
    featured: z.boolean().optional(),
    sort: z.enum(ADMIN_CONTENT_SORT_OPTIONS).optional(),
    q: z.string().optional(),
    ai: z.enum(ADMIN_CONTENT_AI_FILTER_OPTIONS).optional(),
    voice: z.enum(ADMIN_CONTENT_VOICE_FILTER_OPTIONS).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
});

const ADMIN_CONTENT_API_SELECT = "id, title, type, author, category, status, is_featured, embedding, audio_url, narration_status, narration_error, narration_requested_at, narration_started_at, narration_completed_at, created_at, updated_at, content_updated_at, deleted_at";
const ADMIN_CONTENT_API_READINESS_SELECT = "id, title, type, author, category, status, is_featured, embedding, audio_url, narration_status, narration_error, narration_requested_at, narration_started_at, narration_completed_at, created_at, updated_at, content_updated_at, deleted_at, has_content_embedding, total_segments, embedded_segments";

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
    value: { segments?: Array<{ start_time_sec?: number | null; end_time_sec?: number | null }> | null },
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

// Zod schema for creating content
const CreateContentSchema = z.object({
    title: z.string().trim().min(1, "Title is required").max(300),
    author: z.string().optional().nullable(),
    type: z.enum(["podcast", "book", "article", "video"]),
    category: z.string().trim().max(120).optional().nullable(),
    source_url: z.string().url().optional().nullable().or(z.literal("")),
    cover_image_url: z.string().url().optional().nullable().or(z.literal("")),
    hero_image_url: z.string().url().optional().nullable().or(z.literal("")),
    audio_url: z.string().url().optional().nullable().or(z.literal("")),
    // Accept older clients, but never trust a caller-supplied estimate.
    duration_seconds: z.number().int().positive().optional().nullable(),
    status: z.enum(["draft", "verified"]).default("draft"),
    is_featured: z.boolean().default(false),
    quick_mode_json: z.object({
        hook: z.string(),
        big_idea: z.string(),
        key_takeaways: z.array(z.string()),
    }).optional().nullable(),
    series_id: z.guid().optional().nullable(),
    series_order: z.number().int().positive().optional().nullable(),
    segments: z.array(z.object({
        order_index: z.number().int().nonnegative(),
        title: z.string().optional().nullable(),
        markdown_body: z.string(),
        start_time_sec: z.number().int().optional().nullable(),
        end_time_sec: z.number().int().optional().nullable(),
    })).optional().nullable(),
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
    })).optional().nullable(),
}).superRefine(validateSeriesAssignment).superRefine(validateSegmentTimingRanges);

export async function GET(request: NextRequest) {
    const requestId = getRequestId();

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
        const { searchParams } = new URL(request.url);
        const rawFeatured = searchParams.get("featured");

        if (rawFeatured !== null && rawFeatured !== "true" && rawFeatured !== "false") {
            return apiError("VALIDATION_ERROR", "Invalid featured query. Use true or false.", 400, requestId);
        }

        const parsedQuery = AdminContentListQuerySchema.safeParse({
            status: searchParams.get("status") ?? undefined,
            type: searchParams.get("type") ?? undefined,
            featured: rawFeatured === null ? undefined : rawFeatured === "true",
            sort: searchParams.get("sort") ?? undefined,
            q: searchParams.get("q") ?? undefined,
            ai: searchParams.get("ai") ?? undefined,
            voice: searchParams.get("voice") ?? undefined,
            limit: searchParams.get("limit") ?? undefined,
            offset: searchParams.get("offset") ?? undefined,
        });

        if (!parsedQuery.success) {
            return apiError("VALIDATION_ERROR", "Invalid query parameters", 400, requestId);
        }

        const { status, type, featured, limit, offset, q, ai, voice, sort } = parsedQuery.data;
        const supabase = getAdminClient();
        let query = supabase
            .from("content_item")
            .select(ADMIN_CONTENT_API_SELECT, { count: "exact" });

        if (status === "deleted") {
            query = query.not("deleted_at", "is", null);
        } else {
            query = query.is("deleted_at", null);
            if (status) {
                query = query.eq("status", status);
            }
        }

        if (type) {
            query = query.eq("type", type);
        }

        if (featured !== undefined) {
            query = query.eq("is_featured", featured);
        }

        if (voice === "missing") {
            query = query.is("audio_url", null);
        } else if (voice === "stale") {
            query = query.eq("narration_status", "stale");
        }

        if (q) {
            const searchTerm = escapePostgrestLikeValue(q);
            query = query.or(`title.ilike.${searchTerm},author.ilike.${searchTerm}`);
        }

        if (ai === "stale") {
            let staleQuery = supabase
                .from("admin_content_workbench_readiness" as any)
                .select(ADMIN_CONTENT_API_READINESS_SELECT, { count: "exact" })
                .eq("ai_status", "stale");

            if (status === "deleted") {
                staleQuery = staleQuery.not("deleted_at", "is", null);
            } else {
                staleQuery = staleQuery.is("deleted_at", null);
                if (status) {
                    staleQuery = staleQuery.eq("status", status);
                }
            }

            if (type) {
                staleQuery = staleQuery.eq("type", type);
            }

            if (featured !== undefined) {
                staleQuery = staleQuery.eq("is_featured", featured);
            }

            if (voice === "missing") {
                staleQuery = staleQuery.is("audio_url", null);
            } else if (voice === "stale") {
                staleQuery = staleQuery.eq("narration_status", "stale");
            }

            if (q) {
                const searchTerm = escapePostgrestLikeValue(q);
                staleQuery = staleQuery.or(`title.ilike.${searchTerm},author.ilike.${searchTerm}`);
            }

            const sortOrder = getAdminContentSortOrder(normalizeAdminContentSort(sort));
            let orderedStaleQuery = staleQuery.order(sortOrder.column, { ascending: sortOrder.ascending, nullsFirst: false });

            if (sortOrder.column !== "created_at") {
                orderedStaleQuery = orderedStaleQuery.order("created_at", { ascending: false });
            }

            const { data: pagedItems, error, count } = await orderedStaleQuery
                .order("id", { ascending: true })
                .range(offset, offset + limit - 1);

            if (error) {
                throw error;
            }

            return NextResponse.json({
                success: true,
                data: (pagedItems ?? []).map((item: any) => ({
                    ...item,
                    ai_readiness: getAdminAiReadinessFromCounts({
                        status: item.status,
                        hasContentEmbedding: Boolean(item.has_content_embedding),
                        totalSegments: Number(item.total_segments ?? 0),
                        embeddedSegments: Number(item.embedded_segments ?? 0),
                    }),
                })),
                pagination: {
                    total: count ?? (pagedItems ?? []).length,
                    limit,
                    offset,
                },
            });
        }

        const sortOrder = getAdminContentSortOrder(normalizeAdminContentSort(sort));
        let orderedQuery = query.order(sortOrder.column, { ascending: sortOrder.ascending, nullsFirst: false });

        if (sortOrder.column !== "created_at") {
            orderedQuery = orderedQuery.order("created_at", { ascending: false });
        }

        const { data, error, count } = await orderedQuery
            .order("id", { ascending: true })
            .range(offset, offset + limit - 1);

        if (error) {
            throw error;
        }

        const items = data || [];
        const aiReadinessById = await getAdminAiReadinessMap(
            supabase as any,
            items.map((item) => ({
                id: item.id,
                status: item.status,
                embedding: item.embedding,
            }))
        );

        return NextResponse.json({
            success: true,
            data: items.map((item) => ({
                ...item,
                ai_readiness: aiReadinessById[item.id],
            })),
            pagination: {
                total: count ?? 0,
                limit,
                offset,
            },
        });
    } catch (error) {
        logApiError({
            requestId,
            route: "/api/admin/content",
            message: "Error fetching content",
            error,
        });
        return apiError("INTERNAL_ERROR", "Failed to fetch content", 500, requestId);
    }
}

export async function POST(request: NextRequest) {
    const requestId = getRequestId();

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
                route: "/api/admin/content",
                message: "Invalid JSON body for content create",
                error,
            });
            return apiError("INVALID_JSON", "Invalid request body", 400, requestId);
        }

        const parsed = CreateContentSchema.safeParse(body);

        if (!parsed.success) {
            return apiError("VALIDATION_ERROR", "Invalid request", 400, requestId, parsed.error.issues);
        }

        const { segments, artifacts, ...contentData } = parsed.data;
        const verificationIssues = getVerifiedContentIssues({
            status: contentData.status,
            cover_image_url: contentData.cover_image_url,
            category: contentData.category,
            quick_mode_json: contentData.quick_mode_json,
            segments,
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

        const supabase = getAdminClient();
        const manualNarrationState = buildNarrationStateForAudioUrl(contentData.audio_url || null);

        // Create content item
        const { data: contentItem, error: contentError } = await supabase
            .from("content_item")
            .insert({
                title: contentData.title,
                author: contentData.author || null,
                type: contentData.type,
                category: contentData.category || null,
                source_url: contentData.source_url || null,
                cover_image_url: contentData.cover_image_url || null,
                hero_image_url: contentData.hero_image_url || null,
                audio_url: contentData.audio_url || null,
                ...manualNarrationState,
                duration_seconds: summaryReadingSeconds(segments),
                status: contentData.status,
                is_featured: contentData.is_featured,
                quick_mode_json: contentData.quick_mode_json || null,
                series_id: contentData.series_id || null,
                series_order: contentData.series_id ? contentData.series_order ?? null : null,
            })
            .select("id, series_id")
            .single();

        if (contentError) {
            if (isUniqueConstraintViolation(contentError, "idx_content_item_series_order_unique")) {
                return apiError(
                    "VALIDATION_ERROR",
                    "This series order is already used in the selected series",
                    400,
                    requestId,
                    [{ path: ["series_order"], message: "This series order is already used in the selected series" }]
                );
            }

            throw contentError;
        }

        // Create segments if provided
        if (segments && segments.length > 0) {
            const segmentsToInsert = segments.map((segment) => ({
                item_id: contentItem.id,
                order_index: segment.order_index,
                title: segment.title || null,
                markdown_body: segment.markdown_body,
                start_time_sec: segment.start_time_sec ?? null,
                end_time_sec: segment.end_time_sec ?? null,
            }));

            const { error: segmentError } = await supabase
                .from("segment")
                .insert(segmentsToInsert);

            if (segmentError) {
                // Rollback content item if segments failed
                await supabase.from("content_item").delete().eq("id", contentItem.id);
                throw segmentError;
            }
        }

        // Create artifacts if provided
        if (artifacts && artifacts.length > 0) {
            const artifactsToInsert = artifacts.map((artifact) => ({
                item_id: contentItem.id,
                type: artifact.type,
                payload_schema: artifact.payload_schema,
                version: "1.0.0",
            }));

            const { error: artifactError } = await supabase
                .from("artifact")
                .insert(artifactsToInsert);

            if (artifactError) {
                // Rollback everything
                await supabase.from("segment").delete().eq("item_id", contentItem.id);
                await supabase.from("content_item").delete().eq("id", contentItem.id);
                throw artifactError;
            }
        }

        const seriesSlugs = await getSeriesSlugsByIds(supabase, [contentItem.series_id]);
        revalidateContentCreated({
            id: contentItem.id,
            title: contentData.title,
            seriesSlugs,
        });

        let narrationWarning: string | null = null;
        let storyImageWarning: string | null = null;

        if (
            isAutomaticNarrationOnPublishEnabled()
            && contentData.status === "verified"
            && !contentData.audio_url
        ) {
            try {
                const { queued } = await queueNarrationJobIfEligible({
                    supabase,
                    contentId: contentItem.id,
                    row: {
                        audio_url: null,
                        narration_status: manualNarrationState.narration_status,
                        narration_error: manualNarrationState.narration_error,
                        narration_requested_at: manualNarrationState.narration_requested_at,
                        narration_started_at: manualNarrationState.narration_started_at,
                        narration_completed_at: manualNarrationState.narration_completed_at,
                    },
                });

                if (queued) {
                    after(async () => {
                        try {
                            await processNextNarrationJob(`${requestId}:background`);
                        } catch (backgroundError) {
                            logApiError({
                                requestId,
                                route: "/api/admin/content",
                                message: "Background AI narration processor failed after auto-queueing on create",
                                error: backgroundError,
                            });
                        }
                    });
                }
            } catch (queueError) {
                narrationWarning = "Content was published, but AI narration could not be queued automatically.";
                logApiError({
                    requestId,
                    route: "/api/admin/content",
                    message: "Failed to auto-queue AI narration after verified content creation",
                    error: queueError,
                });
            }
        }

        if (contentData.status === "verified") {
            try {
                const { queued } = await requestStoryImageGeneration({
                    supabase,
                    contentId: contentItem.id,
                });

                if (queued) {
                    after(async () => {
                        try {
                            await processNextStoryImageJob(`${requestId}:story-image`);
                        } catch (backgroundError) {
                            logApiError({
                                requestId,
                                route: "/api/admin/content",
                                message: "Background story image processor failed after content creation",
                                error: backgroundError,
                            });
                        }
                    });
                }
            } catch (queueError) {
                storyImageWarning = "Content was published, but its share image could not be prepared automatically.";
                logApiError({
                    requestId,
                    route: "/api/admin/content",
                    message: "Failed to queue story image after verified content creation",
                    error: queueError,
                });
            }
        }

        return NextResponse.json({
            success: true,
            data: {
                id: contentItem.id,
                message: "Content created successfully",
                narration_warning: narrationWarning,
                story_image_warning: storyImageWarning,
            },
        }, { status: 201 });
    } catch (error) {
        logApiError({
            requestId,
            route: "/api/admin/content",
            message: "Error creating content",
            error,
        });
        return apiError("INTERNAL_ERROR", "Failed to create content", 500, requestId);
    }
}
