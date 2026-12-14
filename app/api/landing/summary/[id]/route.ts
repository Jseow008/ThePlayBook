import type { NextRequest } from "next/server";
import { strictPublicRateLimit, rateLimitFailureResponse } from "@/lib/server/rate-limit";
import { getReadPageData } from "@/lib/server/public-content";

// Use the reader's public, withdrawal-aware cache. Never embed five summaries in the home page.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limit = await strictPublicRateLimit(request, {
    limit: 30, windowMs: 60_000, routeLabel: "/api/landing/summary",
  });
  if (!limit.success) return rateLimitFailureResponse(limit, "Too many requests.");
  const { id } = await params;
  const item = await getReadPageData(id);
  if (!item?.segments.length) return new Response(null, { status: 404 });
  return Response.json({
    takeaways: item.quick_mode_json?.key_takeaways ?? [],
    sections: item.segments,
    audio: item.audio_url?.trim() || null,
  }, { headers: { "Cache-Control": "no-store" } });
}
