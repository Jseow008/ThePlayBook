import { NextRequest, NextResponse } from "next/server";
import { trackedShows } from "@/lib/landing-podcasts";
import { createPublicServerClient } from "@/lib/supabase/public-server";
import { rateLimitFailureResponse, strictPublicRateLimit } from "@/lib/server/rate-limit";

const PAGE_SIZE = 12;

export async function GET(request: NextRequest) {
  const rl = await strictPublicRateLimit(request, {
    limit: 30, windowMs: 60_000, routeLabel: "/api/landing/podcasts",
  });
  if (!rl.success) return rateLimitFailureResponse(rl, "Too many requests.");

  const params = request.nextUrl.searchParams;
  const show = trackedShows.find(entry => entry.slug === params.get("show"));
  const page = params.get("page") ?? "0";
  if (!show || !/^(0|[1-9]\d{0,2})$/.test(page)) {
    return NextResponse.json({ error: "Invalid show or page." }, { status: 400 });
  }

  const start = Number(page) * PAGE_SIZE;
  // Only allowlisted host names enter the PostgREST expression.
  const { data, error } = await createPublicServerClient()
    .from("content_item")
    .select("id,title,author,duration_seconds,audio_url")
    .eq("status", "verified")
    .eq("type", "podcast")
    .is("deleted_at", null)
    .or(`author.ilike.${show.host},author.ilike.${show.host} with *`)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .range(start, start + PAGE_SIZE);

  if (error) return NextResponse.json({ error: "Unable to load episodes." }, { status: 500 });

  const rows = data ?? [];
  const episodes = rows.slice(0, PAGE_SIZE).map(({ audio_url, ...row }) => ({
    ...row, audio: Boolean(audio_url?.trim()),
  }));
  return NextResponse.json({ episodes, more: rows.length > PAGE_SIZE }, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" },
  });
}
