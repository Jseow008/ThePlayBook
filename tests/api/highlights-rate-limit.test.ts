import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/library/highlights/route";

// Authentication follows the real limiter. An admitted request stops at 401
// so this test needs neither a database nor a signed-in account.
vi.mock("@/lib/server/account-data-snapshot-auth", () => ({
    getVerifiedAccountDataSession: async () => null,
}));
vi.mock("@/lib/supabase/server", () => ({
    createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
}));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

it("allows 50 highlight reads and 30 creates independently per minute on the same network", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", undefined);
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", undefined);
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.now();

    const send = (method: "GET" | "POST", ip = "192.0.2.1") => {
        const request = new NextRequest("http://localhost/api/library/highlights", {
            method, headers: { "x-forwarded-for": ip },
        });
        return method === "GET" ? GET(request) : POST(request);
    };

    // With a shared bucket these 30 reads blocked the very first save.
    for (let i = 0; i < 30; i++) expect((await send("GET")).status).toBe(401);
    for (let i = 0; i < 30; i++) expect((await send("POST")).status).toBe(401);
    for (let i = 0; i < 20; i++) expect((await send("GET")).status).toBe(401);

    for (const method of ["GET", "POST"] as const) {
        const blocked = await send(method);
        expect(blocked.status).toBe(429);
        expect(blocked.headers.get("Retry-After")).toBe("60");
        expect((await send(method, "192.0.2.2")).status).toBe(401);
    }

    vi.setSystemTime(start + 60_000);
    expect((await send("GET")).status).toBe(401);
    expect((await send("POST")).status).toBe(401);
});
