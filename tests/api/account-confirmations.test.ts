import { NextRequest } from "next/server";
import { POST as reset } from "@/app/api/account-data/reset/route";
import { DELETE as deleteAll } from "@/app/api/library/highlights/route";
import { POST as saveReflection } from "@/app/api/library/reflections/route";

const db = vi.hoisted(() => ({ from: vi.fn(), reset: vi.fn(), user: "123e4567-e89b-12d3-a456-426614174001" }));
vi.mock("@/lib/supabase/server", () => ({
    createClient: async () => ({
        auth: {
            getUser: async () => ({ data: { user: { id: db.user } } }),
            getClaims: async () => ({ data: { claims: { sub: db.user, session_id: "active" } } }),
        },
        from: db.from,
    }),
}));
vi.mock("@/lib/server/rate-limit", () => ({
    rateLimit: async () => ({ success: true }),
    strictPublicRateLimit: async () => ({ success: true }),
}));
vi.mock("@/lib/server/account-data-snapshots", () => ({ resetLibraryForAccount: db.reset }));

beforeEach(() => vi.clearAllMocks());

it.each(["missing", "account", "session"])("blocks bulk writes on %s confirmation mismatch", async mismatch => {
    const headers = new Headers();
    if (mismatch !== "missing") {
        headers.set("x-netflux-account", mismatch === "account" ? "another" : db.user);
        headers.set("x-netflux-session", mismatch === "session" ? "old" : "active");
    }
    expect((await reset(new NextRequest("https://example.test/api/account-data/reset", { method: "POST", headers }))).status).toBe(409);
    expect((await deleteAll(new NextRequest("https://example.test/api/library/highlights", { method: "DELETE", headers }))).status).toBe(409);
    expect(db.reset).not.toHaveBeenCalled();
    expect(db.from).not.toHaveBeenCalled();
});

it("accepts the original confirmed session", async () => {
    const headers = { "x-netflux-account": db.user, "x-netflux-session": "active" };
    db.reset.mockResolvedValueOnce({ resetEpoch: 2 });
    expect((await reset(new NextRequest("https://example.test/api/account-data/reset", { method: "POST", headers }))).status).toBe(200);
    expect(db.reset).toHaveBeenCalledWith(db.user);
    const eq = vi.fn().mockResolvedValue({ count: 1, error: null });
    db.from.mockReturnValue({ select: () => ({ eq }), delete: () => ({ eq }) });
    expect((await deleteAll(new NextRequest("https://example.test/api/library/highlights", { method: "DELETE", headers }))).status).toBe(200);
    expect(eq).toHaveBeenCalledWith("user_id", db.user);
});

it("rejects a queued reflection after the authenticated owner changes", async () => {
    const response = await saveReflection(new NextRequest("https://example.test/api/library/reflections", {
        method: "POST", body: JSON.stringify({
            expected_user_id: "123e4567-e89b-12d3-a456-426614174002",
            content_item_id: "123e4567-e89b-12d3-a456-426614174003", prompt: "What?", reflection_text: "Private",
        }),
    }));
    expect(response.status).toBe(409);
    expect(db.from).not.toHaveBeenCalled();
});
