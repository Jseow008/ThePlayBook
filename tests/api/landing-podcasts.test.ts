import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/landing/podcasts/route";
import { strictPublicRateLimit } from "@/lib/server/rate-limit";

const query = vi.hoisted(() => ({
  from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn(),
}));
vi.mock("@/lib/supabase/public-server", () => ({ createPublicServerClient: () => query }));
vi.mock("@/lib/server/rate-limit", () => ({
  strictPublicRateLimit: vi.fn(),
  rateLimitFailureResponse: () => new Response(null, { status: 429 }),
}));

const request = (params: string) => GET(new NextRequest("http://localhost/api/landing/podcasts?" + params));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(strictPublicRateLimit).mockResolvedValue({ success: true });
});

it.each(["show=unknown", "show=diary&page=-1", "show=diary&page=99999", "show=diary,author.ilike.*"])(
  "rejects invalid podcast requests before querying (%s)", async params => {
    expect((await request(params)).status).toBe(400);
    expect(query.from).not.toHaveBeenCalled();
  }
);

it("returns only public podcast previews with a bounded next page and no audio URLs", async () => {
  query.range.mockResolvedValue({ data: Array.from({ length: 13 }, (_, id) => ({ id, audio_url: "source" })) });
  const response = await request("show=acquired&page=1");
  const result = await response.json();
  expect(query.eq).toHaveBeenCalledWith("status", "verified");
  expect(query.eq).toHaveBeenCalledWith("type", "podcast");
  expect(query.is).toHaveBeenCalledWith("deleted_at", null);
  expect(query.or).toHaveBeenCalledWith("author.ilike.Ben Gilbert and David Rosenthal,author.ilike.Ben Gilbert and David Rosenthal with *");
  expect(query.range).toHaveBeenCalledWith(12, 24);
  expect(result.episodes).toHaveLength(12);
  expect(result.episodes[0]).toEqual({ id: 0, audio: true });
  expect(result.more).toBe(true);
});

it("checks the public rate limit before a lookup", async () => {
  vi.mocked(strictPublicRateLimit).mockResolvedValue({ success: false, retryAfterMs: 500 });
  expect((await request("show=diary")).status).toBe(429);
  expect(query.from).not.toHaveBeenCalled();
});

it("does not leak database details on errors", async () => {
  query.range.mockResolvedValue({ error: { message: "underlying error" } });
  const response = await request("show=huberman");
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("underlying error");
});
