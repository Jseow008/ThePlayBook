import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/landing/summary/[id]/route";

const { read, limit } = vi.hoisted(() => ({ read: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/server/public-content", () => ({ getReadPageData: read }));
vi.mock("@/lib/server/rate-limit", () => ({
  strictPublicRateLimit: limit,
  rateLimitFailureResponse: () => new Response(null, { status: 429 }),
}));

const request = () => GET(new NextRequest("http://localhost/api/landing/summary/title"), {
  params: Promise.resolve({ id: "title" }),
});

beforeEach(() => {
  read.mockReset();
  limit.mockResolvedValue({ success: true });
});

it("returns the public summary without caching or forwarding unrelated title fields", async () => {
  const segments = [{ id: "1", markdown_body: "Body" }];
  read.mockResolvedValue({ segments, title: "Test", quick_mode_json: { key_takeaways: ["Idea"] }, audio_url: " " });
  const response = await request();
  expect(read).toHaveBeenCalledWith("title");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ sections: segments, takeaways: ["Idea"], audio: null });
});

it.each([null, { segments: [] }])("returns 404 for withdrawn or empty content", async item => {
  read.mockResolvedValue(item);
  expect((await request()).status).toBe(404);
});

it("applies the public limit before looking up a summary", async () => {
  limit.mockResolvedValueOnce({ success: false });
  expect((await request()).status).toBe(429);
  expect(read).not.toHaveBeenCalled();
});
