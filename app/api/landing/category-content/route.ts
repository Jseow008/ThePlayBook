import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
    getCanonicalContentCategory,
    getContentCategoryRawValues,
} from "@/lib/content-categories";
import { landingPublicationWindow } from "@/lib/landing-publications";
import { createPublicServerClient } from "@/lib/supabase/public-server";
import { rateLimitFailureResponse, strictPublicRateLimit } from "@/lib/server/rate-limit";

const ShelfQuerySchema = z.union([
    z.object({
        period: z.literal("7d"),
        category: z.null(),
        values: z.array(z.string()).max(0),
    }),
    z.object({
        period: z.null(),
        category: z.string().trim().min(1).max(80),
        values: z.array(z.string().trim().min(1).max(80)).max(20),
    }),
]);

const LANDING_CATEGORY_SELECT =
    "id, type, title, author, cover_image_url, hero_image_url, category, duration_seconds, audio_url, created_at, published_at, is_featured";

export async function GET(request: NextRequest) {
    const rl = await strictPublicRateLimit(request, {
        limit: 30,
        windowMs: 60_000,
        routeLabel: "/api/landing/category-content",
    });

    if (!rl.success) {
        return rateLimitFailureResponse(rl, "Too many requests.");
    }

    const params = request.nextUrl.searchParams;
    const parsed = ShelfQuerySchema.safeParse({
        period: params.get("period"),
        category: params.get("category"),
        values: params.getAll("value"),
    });

    if (!parsed.success) {
        return NextResponse.json({ error: "Choose a category or recent titles." }, { status: 400 });
    }

    const supabase = createPublicServerClient();
    const query = supabase
        .from("content_item")
        .select(LANDING_CATEGORY_SELECT)
        .eq("status", "verified")
        .is("deleted_at", null);

    if (parsed.data.period === null) {
        const canonicalCategory = getCanonicalContentCategory(parsed.data.category);
        const suppliedRawValues = parsed.data.values.filter(
            (value) => getCanonicalContentCategory(value) === canonicalCategory
        );
        const categoryValues = Array.from(new Set([
            ...getContentCategoryRawValues(canonicalCategory),
            ...suppliedRawValues,
        ]));
        query.in("category", categoryValues).order("is_featured", { ascending: false });
    } else {
        const { start, end } = landingPublicationWindow();
        query.gte("published_at", start).lte("published_at", end);
    }

    const { data, error } = await query.order("published_at", { ascending: false }).limit(16);

    if (error) {
        console.error("Landing category content fetch failed:", error);
        return NextResponse.json({ error: "Failed to fetch category content." }, { status: 500 });
    }

    return NextResponse.json(
        { items: data ?? [] },
        {
            headers: {
                "Cache-Control": parsed.data.period === "7d"
                    ? "public, max-age=0, s-maxage=300, stale-while-revalidate=60"
                    : "public, s-maxage=300, stale-while-revalidate=3600",
            },
        }
    );
}
