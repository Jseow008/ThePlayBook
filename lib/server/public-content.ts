import "server-only";
import { getContentChatSpeaker, type SpeakerCredit } from "@/lib/content-contributors";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import { APP_NAME } from "@/lib/brand";
import { buildReadPath } from "@/lib/content-paths";
import { SITE_URL } from "@/lib/seo";
import { createPublicServerClient } from "@/lib/supabase/public-server";
import { PUBLIC_READER_CACHE_TAG, PUBLIC_READER_MAX_AGE_MS, publicReaderItemCacheTag } from "@/lib/server/reader-cache-config";
import type { ContentItem } from "@/types/database";
import { QuickModeSchema } from "@/types/domain";
import type {
    ArtifactSummary,
    ContentItemWithSegments,
    ContentSeriesSummary,
    QuickMode,
    SegmentFull,
    SeriesAdjacentItem,
    SeriesContext,
} from "@/types/domain";

const siteUrl = SITE_URL;

const PREVIEW_SELECT =
    "id, type, title, source_url, status, quick_mode_json, duration_seconds, author, cover_image_url, category, audio_url, created_at, series_id, series_order";
const READ_SELECT = `
    id, type, title, source_url, status, quick_mode_json, duration_seconds, author, cover_image_url, category, audio_url, series_id, series_order, reading_revision, created_at, updated_at, content_updated_at,
    content_contributor(name, role, position, is_default_speaker),
    segments:segment(id, item_id, order_index, title, markdown_body, start_time_sec, end_time_sec, deleted_at),
    artifacts:artifact(id, type, payload_schema, version)
`;

interface MetadataSource {
    id: string;
    type: string;
    title: string;
    author: string | null;
    category: string | null;
    cover_image_url: string | null;
    duration_seconds?: number | null;
    quick_mode_json?: unknown;
}

interface PreviewPageData {
    item: ContentItem;
    segmentCount: number;
    seriesContext: SeriesContext | null;
}

interface CategoryStat {
    category: string;
    count: number;
}

export interface SeriesPageData {
    series: ContentSeriesSummary;
    items: ContentItem[];
}

interface ReadContentRow {
    reading_revision: string | null;
    id: string;
    type: string;
    title: string;
    source_url: string | null;
    status: string;
    quick_mode_json: QuickMode | null;
    duration_seconds: number | null;
    author: string | null;
    cover_image_url: string | null;
    category: string | null;
    audio_url: string | null;
    series_id: string | null;
    series_order: number | null;
    created_at: string;
    updated_at: string;
    content_updated_at: string | null;
    content_contributor: SpeakerCredit[];
    segments: Array<{
        id: string;
        item_id: string;
        order_index: number;
        title: string | null;
        markdown_body: string;
        start_time_sec: number | null;
        end_time_sec: number | null;
        deleted_at: string | null;
    }>;
    artifacts: Array<{
        id: string;
        type: string;
        payload_schema: ArtifactSummary["payload_schema"];
        version: number;
    }>;
}

interface ContentSeriesRow {
    id: string;
    slug: string;
    title: string;
    description: string | null;
}

interface AdjacentContentRow {
    id: string;
    title: string;
    series_order: number | null;
}

function normalizeMetadataLabel(value: string | null | undefined) {
    if (!value) return null;

    const label = value
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!label) return null;

    return label.replace(/\b\w/g, (match) => match.toUpperCase());
}

function buildContentKind(content: MetadataSource) {
    const typeLabel = normalizeMetadataLabel(content.type);
    if (typeLabel) return `${typeLabel} summary`;

    const categoryLabel = normalizeMetadataLabel(content.category);
    if (categoryLabel) return `${categoryLabel} summary`;

    return "Summary";
}

function punctuateDescription(value: string) {
    return /[.!?]$/.test(value) ? value : `${value}.`;
}

function buildHookDescription(value: unknown) {
    const parsed = QuickModeSchema.safeParse(value);
    if (!parsed.success) return null;

    const hook = parsed.data.hook.replace(/\s+/g, " ").trim();
    if (!hook) return null;

    return punctuateDescription(hook);
}

function buildDescription(content: MetadataSource) {
    const hookDescription = buildHookDescription(content.quick_mode_json);
    if (hookDescription) return hookDescription;

    const readingMinutes = content.duration_seconds
        ? Math.max(1, Math.round(content.duration_seconds / 60))
        : null;
    const prefix = readingMinutes ? `A ${readingMinutes}-minute` : "A concise";
    const kind = buildContentKind(content).toLowerCase();

    return content.author
        ? `${prefix} ${kind} featuring ${content.author}.`
        : `Read the key ideas on ${APP_NAME}.`;
}

function buildContentOgImageUrl(contentId: string) {
    return `${siteUrl}/api/og/content/${encodeURIComponent(contentId)}`;
}

async function getSeriesContext(
    item: { series_id: string | null; series_order: number | null },
    rejectErrors = false,
): Promise<SeriesContext | null> {
    if (!item.series_id || typeof item.series_order !== "number") {
        return null;
    }

    const supabase = createPublicServerClient();

    const [
        { data: seriesData, error: seriesError },
        { data: previousRows, error: previousError },
        { data: nextRows, error: nextError },
        { count, error: countError },
    ] = await Promise.all([
        supabase
            .from("content_series")
            .select("id, slug, title, description")
            .eq("id", item.series_id)
            .maybeSingle(),
        supabase
            .from("content_item")
            .select("id, title, series_order")
            .eq("series_id", item.series_id)
            .eq("status", "verified")
            .is("deleted_at", null)
            .lt("series_order", item.series_order)
            .order("series_order", { ascending: false })
            .limit(1),
        supabase
            .from("content_item")
            .select("id, title, series_order")
            .eq("series_id", item.series_id)
            .eq("status", "verified")
            .is("deleted_at", null)
            .gt("series_order", item.series_order)
            .order("series_order", { ascending: true })
            .limit(1),
        supabase
            .from("content_item")
            .select("id", { count: "exact", head: true })
            .eq("series_id", item.series_id)
            .eq("status", "verified")
            .is("deleted_at", null),
    ]);

    const error = seriesError ?? previousError ?? nextError ?? countError;
    if (error && rejectErrors) throw error;
    if (error || !seriesData) {
        return null;
    }

    const series = seriesData as ContentSeriesRow;
    const previousItem = ((previousRows ?? [])[0] ?? null) as AdjacentContentRow | null;
    const nextItem = ((nextRows ?? [])[0] ?? null) as AdjacentContentRow | null;

    const normalizeAdjacentItem = (entry: AdjacentContentRow | null): SeriesAdjacentItem | null => {
        if (!entry || typeof entry.series_order !== "number") {
            return null;
        }

        return {
            id: entry.id,
            title: entry.title,
            series_order: entry.series_order,
        };
    };

    return {
        series,
        totalItems: count ?? 0,
        currentOrder: item.series_order,
        previousItem: normalizeAdjacentItem(previousItem),
        nextItem: normalizeAdjacentItem(nextItem),
    };
}

export function buildPublicContentMetadata(
    content: MetadataSource,
    route: "preview" | "read"
): Metadata {
    const title = content.title;
    const description = buildDescription(content);
    const images = [{ url: buildContentOgImageUrl(content.id), width: 1200, height: 630, alt: content.title }];
    const path = route === "read" ? buildReadPath(content) : `/${route}/${content.id}`;
    const url = `${siteUrl}${path}`;

    return {
        title,
        description,
        openGraph: {
            title,
            description,
            url,
            images,
            type: "article",
        },
        twitter: {
            card: "summary_large_image",
            title,
            description,
            images,
        },
        alternates: route === "read"
            ? {
                canonical: url,
            }
            : undefined,
    };
}

export function buildPublicContentDescription(content: MetadataSource) {
    return buildDescription(content);
}

export const getPreviewPageData = cache(async (id: string): Promise<PreviewPageData | null> => {
    const supabase = createPublicServerClient();
    const [{ data, error }, { count, error: segmentError }] = await Promise.all([
        supabase
            .from("content_item")
            .select(PREVIEW_SELECT)
            .eq("id", id)
            .eq("status", "verified")
            .is("deleted_at", null)
            .single(),
        supabase
            .from("segment")
            .select("*", { count: "exact", head: true })
            .eq("item_id", id)
            .is("deleted_at", null),
    ]);

    if (error || !data || segmentError) {
        return null;
    }

    const seriesContext = await getSeriesContext(data as Pick<ContentItem, "series_id" | "series_order">);

    return {
        item: data as ContentItem,
        segmentCount: count ?? 0,
        seriesContext,
    };
});

async function readPublicReader(id: string): Promise<ContentItemWithSegments | null> {
    const supabase = createPublicServerClient();
    const { data, error } = await supabase
        .from("content_item")
        .select(READ_SELECT)
        .eq("id", id)
        .eq("status", "verified")
        .is("deleted_at", null)
        .order("order_index", { referencedTable: "segment", ascending: true })
        .maybeSingle();

    // An outage must not become a cached 404 or renew an expired public copy.
    if (error) throw error;
    if (!data) return null;

    const content = data as unknown as ReadContentRow;
    const seriesContext = await getSeriesContext(content, true);

    return {
        id: content.id,
        type: content.type,
        title: content.title,
        source_url: content.source_url,
        status: content.status,
        category: content.category,
        quick_mode_json: content.quick_mode_json,
        duration_seconds: content.duration_seconds,
        author: content.author,
        chatSpeaker: getContentChatSpeaker(content),
        cover_image_url: content.cover_image_url,
        audio_url: content.audio_url,
        series_id: content.series_id,
        series_order: content.series_order,
        created_at: content.created_at,
        updated_at: content.updated_at,
        content_updated_at: content.content_updated_at,
        reading_revision: content.reading_revision,
        seriesContext,
        segments: content.segments
            .filter((segment) => !segment.deleted_at)
            .sort((left, right) => left.order_index - right.order_index)
            .map((segment) => ({
                id: segment.id,
                item_id: segment.item_id,
                order_index: segment.order_index,
                title: segment.title,
                markdown_body: segment.markdown_body,
                start_time_sec: segment.start_time_sec,
                end_time_sec: segment.end_time_sec,
            })) as SegmentFull[],
        artifacts: content.artifacts as ArtifactSummary[],
    };
}

// React cache still deduplicates metadata/page work within a render. Only the
// cookie-free, public-policy projection persists across requests; personal
// progress, notes, highlights and sessions never enter this cache or its key.
export const getReadPageData = cache(async (id: string): Promise<ContentItemWithSegments | null> => {
    if (!z.guid().safeParse(id).success) return null;
    let refresh: Promise<{ item: ContentItemWithSegments | null; checkedAt: number }> | undefined;
    // Use a new key so pre-existing cache entries are rebuilt with the item tag.
    const cachedRead = unstable_cache(async (contentId: string) => {
        refresh = readPublicReader(contentId).then(item => ({ item, checkedAt: Date.now() }));
        return refresh;
    }, ["public-reader-v5", process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""], {
        revalidate: PUBLIC_READER_MAX_AGE_MS / 1000,
        tags: [PUBLIC_READER_CACHE_TAG, publicReaderItemCacheTag(id)],
    });
    const cached = await cachedRead(id.toLowerCase());
    // Next's time-based revalidation can return stale data while refreshing.
    // At the boundary, await that same refresh (including errors), so expired
    // withdrawals, deleted segments and external edits are not served again.
    if (Date.now() - cached.checkedAt >= PUBLIC_READER_MAX_AGE_MS) {
        const refreshed = await (refresh ?? readPublicReader(id.toLowerCase()).then(item => ({ item, checkedAt: Date.now() })));
        return refreshed.item;
    }
    return cached.item;
});

export const getSeriesPageData = cache(async (slug: string): Promise<SeriesPageData | null> => {
    const supabase = createPublicServerClient();
    const { data: seriesData, error: seriesError } = await supabase
        .from("content_series")
        .select("id, slug, title, description")
        .eq("slug", slug)
        .single();

    if (seriesError || !seriesData) {
        return null;
    }

    const { data: itemsData, error: itemsError } = await supabase
        .from("content_item")
        .select(PREVIEW_SELECT)
        .eq("series_id", seriesData.id)
        .eq("status", "verified")
        .is("deleted_at", null)
        .not("series_order", "is", null)
        .order("series_order", { ascending: true });

    if (itemsError) {
        return null;
    }

    return {
        series: seriesData as ContentSeriesSummary,
        items: (itemsData ?? []) as ContentItem[],
    };
});

export const getCategoryStats = cache(async (): Promise<CategoryStat[]> => {
    const supabase = createPublicServerClient();
    const { data, error } = await supabase.rpc("get_category_stats");
    if (error) {
        throw error;
    }
    return (data as CategoryStat[] | null) ?? [];
});
