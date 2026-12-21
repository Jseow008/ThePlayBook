import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST, PATCH, DELETE } from "@/app/api/library/insights/route";
import { createClient } from "@/lib/supabase/server";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/server/rate-limit", () => ({ rateLimit: async () => ({ success: true }) }));

const user = "115142a0-9138-4f00-b465-3856fb29ad88";
const id = "413f5bba-a754-4411-95eb-ee2991f77523";
const source = { kind: "library" };
const payload = { source, reply_key: '["a","b"]', question: "Why?", answer: "To protect focus.", citations: [] };
const saved = { ...payload, id, created_at: "2026-12-20T12:00:00Z", personal_note: "", version: 1 };
const request = (method: string, data?: unknown, owner = user, query = "") =>
    new NextRequest("http://localhost/api/library/insights" + query, {
        method, headers: { "x-insight-owner": owner }, body: JSON.stringify(data),
    });
const table = {
    insert: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(), abortSignal: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(),
};
const from = vi.fn(() => table);

describe("private AI insights", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(createClient).mockResolvedValue({
            auth: { getUser: async () => ({ data: { user: { id: user } } }) }, from,
        } as unknown as Awaited<ReturnType<typeof createClient>>);
    });

    it("rejects stale tabs and invalid owner overrides before any query", async () => {
        expect((await GET(request("GET", undefined, id))).status).toBe(401);
        expect(from).not.toHaveBeenCalled();
        expect((await POST(request("POST", { ...payload, user_id: id }))).status).toBe(400);
        expect((await POST(request("POST", { ...payload, citations: [{ label: "link", href: "https://example.org" }] }))).status).toBe(400);
        expect(table.insert).not.toHaveBeenCalled();
    });

    it("saves once, preserves later edits on retry, and rejects reusing the same key for another exchange", async () => {
        table.single.mockResolvedValueOnce({ data: saved });
        const response = await POST(request("POST", payload));
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({ data: saved, created: true });
        expect(table.insert).toHaveBeenCalledWith({ ...payload, user_id: user, content_item_id: null });
        const edited = { ...saved, personal_note: "My idea", version: 2 };
        table.single.mockResolvedValue({ error: { code: "23505" } });
        table.maybeSingle.mockResolvedValue({ data: edited });
        expect(await (await POST(request("POST", payload))).json()).toEqual({ data: edited, created: false });
        expect((await POST(request("POST", { ...payload, answer: "Changed" }))).status).toBe(409);
        expect(table.update).not.toHaveBeenCalled();
    });

    it("checks the rendered passage and derives the title from the verified source", async () => {
        const passage = { text: "Focus.", anchorStart: 0, anchorEnd: 6, segmentId: user };
        const input = { ...payload, source: { kind: "passage", contentId: id, title: "claimed", author: "claimed", passage } };
        const content = { data: { title: "Original", author: "Writer" } };
        table.maybeSingle.mockResolvedValueOnce(content).mockResolvedValueOnce({ data: { markdown_body: "Changed." } });
        expect((await POST(request("POST", input))).status).toBe(409);
        expect(table.insert).not.toHaveBeenCalled();
        table.maybeSingle.mockResolvedValueOnce(content).mockResolvedValueOnce({ data: { title: "One", markdown_body: "**Focus.**" } });
        table.single.mockResolvedValueOnce({ data: { ...saved, source: input.source } });
        expect((await POST(request("POST", input))).status).toBe(201);
        expect(table.insert.mock.calls[0][0].source).toMatchObject({ title: "Original", author: "Writer", section: "One", passage });
    });

    it("scopes search and paging to one account and keeps private content out of caches", async () => {
        table.abortSignal.mockResolvedValue({ data: [saved], count: 25 });
        const res = await GET(request("GET", undefined, user, "?offset=24&q=focus&content=" + id));
        expect(res.headers.get("Cache-Control")).toBe("private, no-store");
        expect(await res.json()).toEqual({ data: [saved], count: 25 });
        expect(table.eq).toHaveBeenCalledWith("user_id", user);
        expect(table.eq).toHaveBeenCalledWith("content_item_id", id);
        expect(table.ilike).toHaveBeenCalledWith("search_text", "%focus%");
        expect(table.range).toHaveBeenCalledWith(24, 47);
    });

    it("returns only IDs for restoring saved buttons and counts for a closed drawer", async () => {
        table.abortSignal.mockResolvedValue({ data: [saved], count: 1 });
        const keys = await GET(request("GET", undefined, user, "?kind=library&view=keys"));
        expect(await keys.json()).toEqual({ data: [], count: 0, keys: [{ id, reply_key: saved.reply_key }] });
        expect(table.select).toHaveBeenCalledWith("id,reply_key");
        expect(table.eq).toHaveBeenCalledWith("source->>kind", "library");
        const count = await GET(request("GET", undefined, user, "?content=" + id + "&view=count"));
        expect(await count.json()).toEqual({ data: [], count: 1 });
        expect(table.select).toHaveBeenCalledWith(expect.any(String), { count: "exact", head: true });
    });

    it("only changes the annotation and refuses stale edits or Undo", async () => {
        expect((await PATCH(request("PATCH", { id, version: 1, answer: "replace", note: "" }))).status).toBe(400);
        table.maybeSingle.mockResolvedValueOnce({ data: { id } }).mockResolvedValue({ data: null });
        expect((await PATCH(request("PATCH", { id, version: 1, note: "  Monday " }))).status).toBe(200);
        expect(table.update).toHaveBeenCalledWith({ personal_note: "Monday" });
        expect((await PATCH(request("PATCH", { id, version: 1, note: "stale" }))).status).toBe(409);
        expect((await DELETE(request("DELETE", { id, version: 1 }))).status).toBe(409);
        expect(table.eq).toHaveBeenCalledWith("version", 1);
    });
});
