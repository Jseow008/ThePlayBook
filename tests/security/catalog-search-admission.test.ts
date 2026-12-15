import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { searchPublicCatalog } from "@/lib/server/public-catalog-search";
import SearchPage from "@/app/(public)/search/page";
import { GET } from "@/app/api/catalog/search/route";

const { rpc, clientHeaders } = vi.hoisted(() => ({
    rpc: vi.fn(() => ({
        abortSignal: async (signal: AbortSignal) => {
            signal.throwIfAborted();
            return { data: [], error: null };
        },
    })),
    clientHeaders: { "x-forwarded-for": "192.0.2.23" },
}));

vi.mock("@/lib/supabase/public-server", () => ({ createPublicServerClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({ rpc }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(clientHeaders) }));
vi.mock("@/components/ui/SearchInput", () => ({ SearchInput: () => null }));
vi.mock("@/components/ui/ContentCard", () => ({ ContentCard: () => null }));

afterEach(() => vi.unstubAllEnvs());

it("shares the actual local quota between the search page and API while keeping independent readers separate", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("CATALOG_SEARCH_CURSOR_SECRET", "synthetic-search-fixture");
    const search = (headers = clientHeaders) => GET(new NextRequest(
        "http://localhost/api/catalog/search?q=fixture&type=video", { headers },
    ));
    await SearchPage({ searchParams: Promise.resolve({ q: "fixture", type: "book" }) });
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledOnce());
    const limit = 60;
    for (let i = 1; i < limit; i++) expect((await search()).status).toBe(200);
    const denied = await search();
    expect(denied.status).toBe(429);
    expect(Number(denied.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(rpc).toHaveBeenCalledTimes(limit);
    expect((await search({ "x-forwarded-for": "192.0.2.24" })).status).toBe(200);
});

it("rejects unidentified hosted searches before issuing a database request", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    rpc.mockClear();
    const res = await GET(new NextRequest("https://example.invalid/api/catalog/search?q=fixture", {
        headers: clientHeaders,
    }));
    expect(res.status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
});

it.each(["q=a&q=b", "type=article&type=video", "inside=1&inside=1", "cursor=a&cursor=b", "category=A&category=B"])(
    "rejects ambiguous API parameters before a catalog read (%s)",
    async params => {
        rpc.mockClear();
        const res = await GET(new NextRequest("http://localhost/api/catalog/search?" + params));
        expect(res.status).toBe(400);
        expect(rpc).not.toHaveBeenCalled();
    },
);

it.each(["deadline", "caller"])("cancels the in-flight RPC on %s and clears its timer", async cause => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("CATALOG_SEARCH_CURSOR_SECRET", "synthetic-search-fixture");
    const caller = new AbortController();
    const aborted = vi.fn();
    rpc.mockImplementationOnce(() => ({
        abortSignal: (signal: AbortSignal) => new Promise<never>((_, reject) => {
            signal.addEventListener("abort", () => {
                aborted();
                reject(signal.reason);
            }, { once: true });
        }),
    }));
    vi.useFakeTimers();
    try {
        const response = searchPublicCatalog({ q: "fixture" }, {
            headers: new Headers({ "x-forwarded-for": "192.0.2.73" }),
            nextUrl: { pathname: "/api/catalog/search" },
            signal: caller.signal,
        }, "/api/catalog/search");
        const rejected = expect(response).rejects.toMatchObject({
            name: cause === "deadline" ? "TimeoutError" : "AbortError",
        });
        await vi.advanceTimersByTimeAsync(3_999);
        expect(aborted).not.toHaveBeenCalled();
        if (cause === "caller") caller.abort();
        else await vi.advanceTimersByTimeAsync(1);
        await rejected;
        expect(aborted).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
    } finally {
        vi.useRealTimers();
    }
});
