import "server-only";

import { z } from "zod";
import { buildCanonicalCategoryStats, getCanonicalContentCategory, getContentCategoryRawValues, isContentCategory } from "@/lib/content-categories";
import { CATALOG_SEARCH_TIMEOUT_MS, searchCatalog } from "@/lib/server/catalog-search";
import { strictPublicRateLimit } from "@/lib/server/rate-limit";
import { trustedNetworkIdentifier } from "@/lib/server/rate-limit-identity";
import { getSearchCategoryStats } from "@/lib/server/search-catalog";

export const SEARCHABLE_TYPES = ["book", "podcast", "article", "video"] as const;
export const CATALOG_SEARCH_QUERY_MAX_LENGTH = 512;
export const CATALOG_SEARCH_CATEGORY_MAX_LENGTH = 120;
export const CATALOG_SEARCH_CURSOR_MAX_LENGTH = 2048;

const searchTypeSchema = z.string().max(16).trim().toLowerCase().pipe(z.enum(SEARCHABLE_TYPES));
const searchParamsSchema = z.object({
    q: z.string().max(CATALOG_SEARCH_QUERY_MAX_LENGTH).optional(),
    category: z.string().max(CATALOG_SEARCH_CATEGORY_MAX_LENGTH).trim().optional(),
    type: searchTypeSchema.optional(),
    inside: z.literal("1").optional(),
    cursor: z.string().max(CATALOG_SEARCH_CURSOR_MAX_LENGTH).optional(),
});

export function normalizeCatalogSearchType(type?: string) {
    const parsed = searchTypeSchema.safeParse(type);
    return parsed.success ? parsed.data : undefined;
}

export function readPublicCatalogSearchParams(params: Pick<URLSearchParams, "getAll">) {
    return Object.fromEntries(Object.keys(searchParamsSchema.shape).map((key) => {
        const values = params.getAll(key);
        return [key, values.length > 1 ? values : values[0]];
    }));
}

const PUBLIC_SEARCH_WINDOW_MS = 60_000;

export class PublicCatalogSearchError extends Error {
    constructor(
        public readonly code: "INPUT_INVALID" | "RATE_LIMITED" | "RATE_LIMIT_UNAVAILABLE",
        public readonly retryAfterMs = PUBLIC_SEARCH_WINDOW_MS,
    ) {
        super(code === "INPUT_INVALID"
            ? "Invalid catalog search."
            : code === "RATE_LIMITED"
                ? "Too many searches. Please wait a moment and try again."
                : "Search is temporarily unavailable.");
    }
}

async function resolveCategoryStats(signal?: AbortSignal) {
    signal?.throwIfAborted();
    const stats = getSearchCategoryStats().catch(() => []);
    if (!signal) return stats;

    let onAbort: (() => void) | undefined;
    try {
        const aborted = new Promise<never>((_, reject) => {
            onAbort = () => reject(signal.reason);
            signal.addEventListener("abort", onAbort, { once: true });
        });
        return await Promise.race([stats, aborted]);
    } finally {
        if (onAbort) signal.removeEventListener("abort", onAbort);
    }
}

export async function resolveCatalogSearchCategories(category?: string, signal?: AbortSignal) {
    if (!category) return [];
    const canonical = getCanonicalContentCategory(category);
    if (!isContentCategory(canonical)) return [category];

    const stats = await resolveCategoryStats(signal);
    const topic = buildCanonicalCategoryStats(stats).find((item) => item.category === canonical);
    return topic?.rawValues ?? getContentCategoryRawValues(canonical);
}

export async function searchPublicCatalog(input: unknown, request: {
    headers: Pick<Headers, "get">;
    nextUrl: { pathname: string };
    signal?: AbortSignal;
}, route: "/search" | "/api/catalog/search") {
    const parsed = searchParamsSchema.safeParse(input);
    if (!parsed.success) throw new PublicCatalogSearchError("INPUT_INVALID");
    request.signal?.throwIfAborted();

    const identifier = trustedNetworkIdentifier(request);
    if (!identifier) throw new PublicCatalogSearchError("RATE_LIMIT_UNAVAILABLE");

    const admission = await strictPublicRateLimit(request, {
        scope: "public-catalog-search",
        key: "network:v1",
        routeLabel: route,
        limit: 60,
        windowMs: PUBLIC_SEARCH_WINDOW_MS,
        identifier,
    });
    if (!admission.success) {
        throw new PublicCatalogSearchError(
            admission.unavailable ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED",
            admission.retryAfterMs,
        );
    }
    request.signal?.throwIfAborted();

    const controller = new AbortController();
    const cancel = () => controller.abort(request.signal?.reason);
    const timeout = setTimeout(() => {
        controller.abort(new DOMException("Catalog search timed out.", "TimeoutError"));
    }, CATALOG_SEARCH_TIMEOUT_MS);
    request.signal?.addEventListener("abort", cancel, { once: true });
    const { signal } = controller;
    try {
        const categories = await resolveCatalogSearchCategories(parsed.data.category, signal);
        signal.throwIfAborted();
        return await searchCatalog({
            inside: parsed.data.inside === "1",
            query: parsed.data.q ?? "",
            categories,
            type: parsed.data.type ?? null,
            cursor: parsed.data.cursor ?? null,
            signal,
        });
    } finally {
        clearTimeout(timeout);
        request.signal?.removeEventListener("abort", cancel);
    }
}
