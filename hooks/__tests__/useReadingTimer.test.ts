// @vitest-environment jsdom
import { renderHook as renderTestHook, act, cleanup } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useReadingTimer } from "../useReadingTimer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";

function renderHook(callback: () => ReturnType<typeof useReadingTimer>) {
    const client = new QueryClient();
    return renderTestHook(callback, {
        wrapper: ({ children }: { children: ReactNode }) =>
            createElement(QueryClientProvider, { client }, children),
    });
}

const visitor = "123e4567-e89b-12d3-a456-426614174111";
const token = (expiry: number) => `v1.${visitor}.${expiry}.${"s".repeat(43)}`;
const fresh = () => {
    const expires_at = Date.now() + 3600_000;
    return Response.json({ visitor_id: visitor, visitor_token: token(expires_at), expires_at });
};

describe("useReadingTimer", () => {
    function getActivityLogFetchCall() {
        const calls = vi.mocked(fetch).mock.calls.filter((call) => call[0] === "/api/activity/log");
        expect(calls).toHaveLength(1);
        return calls[0];
    }

    beforeEach(() => {
        vi.useFakeTimers();
        const storage = new Map<string, string>();
        vi.mocked(localStorage.getItem).mockImplementation(key => storage.get(key) ?? null);
        vi.mocked(localStorage.setItem).mockImplementation((key, value) => { storage.set(key, value); });
        vi.mocked(localStorage.removeItem).mockImplementation(key => { storage.delete(key); });
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
        global.fetch = vi.fn((input) => {
            if (input === "/api/activity/anonymous-session") {
                return Promise.resolve(fresh());
            }

            return Promise.resolve(new Response(null, { status: 200 }));
        });
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("separates partial batches and elapsed time at an account change", async () => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
        let scope: `user:${string}` = "user:a";
        const view = renderHook(() => useReadingTimer("item", scope));
        act(() => { vi.advanceTimersByTime(55_000); });
        scope = "user:b";
        view.rerender();
        expect(view.result.current.secondsRead).toBe(0);
        act(() => { vi.advanceTimersByTime(5_000); });
        view.unmount();
        const batches = vi.mocked(fetch).mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
        expect(batches).toEqual([
            { content_id: "item", duration_seconds: 55, expected_user_id: "a" },
            { content_id: "item", duration_seconds: 5, expected_user_id: "b" },
        ]);
    });

    it("increments secondsRead when document is visible", () => {
        // Mock visibilityState
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });

        const { result } = renderHook(() => useReadingTimer("test-content-id"));

        expect(result.current.secondsRead).toBe(0);

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(result.current.secondsRead).toBe(2);
    });

    it("does not increment when document is hidden", () => {
        let isVisible = "hidden";
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => isVisible,
        });

        const { result } = renderHook(() => useReadingTimer("test-content-id"));

        act(() => {
            vi.advanceTimersByTime(2000);
        });

        expect(result.current.secondsRead).toBe(0);

        // Transition to visible
        isVisible = "visible";
        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
            vi.advanceTimersByTime(1000);
        });

        expect(result.current.secondsRead).toBe(1);
    });

    it("flushes a full batch while the reader remains open", async () => {
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });

        renderHook(() => useReadingTimer("test-content-id"));

        await act(async () => {
            vi.advanceTimersByTime(65 * 1000); // 65 seconds
            await Promise.resolve();
        });

        const fetchArgs = getActivityLogFetchCall();
        expect(fetchArgs[0]).toBe("/api/activity/log");

        // We can parse the fetch body
        const reqOpts = fetchArgs[1];
        const bodyObj = JSON.parse(reqOpts?.body as string);

        expect(bodyObj.duration_seconds).toBe(60);
        expect(bodyObj.expected_user_id).toBeNull();
        expect(bodyObj.content_id).toBe("test-content-id");
        expect(bodyObj.visitor_id).toBe("123e4567-e89b-12d3-a456-426614174111");
        expect(bodyObj.visitor_token).toBe(token(Number(localStorage.getItem("netflux_reader_visitor_token_expires_at"))));
    });

    it("flushes a short session on unmount", async () => {
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });

        const { unmount } = renderHook(() => useReadingTimer("test-content-id"));

        act(() => {
            vi.advanceTimersByTime(30 * 1000); // 30 seconds
        });

        // Flush the short session under its original guest identity.
        await act(async () => {
            unmount();
            await Promise.resolve();
        });

        const fetchArgs = getActivityLogFetchCall();
        expect(fetchArgs[0]).toBe("/api/activity/log");

        const reqOpts = fetchArgs[1];
        const bodyObj = JSON.parse(reqOpts?.body as string);

        expect(bodyObj.duration_seconds).toBe(30);
        expect(bodyObj.content_id).toBe("test-content-id");
        expect(typeof bodyObj.visitor_id).toBe("string");
        expect(bodyObj.visitor_token).toBe(token(Number(localStorage.getItem("netflux_reader_visitor_token_expires_at"))));
    });

    it("flushes a short session on pagehide", async () => {
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });

        renderHook(() => useReadingTimer("test-content-id"));

        await act(async () => {
            vi.advanceTimersByTime(30 * 1000);
            window.dispatchEvent(new Event("pagehide"));
            await Promise.resolve();
        });

        const fetchArgs = getActivityLogFetchCall();
        const reqOpts = fetchArgs[1];
        const bodyObj = JSON.parse(reqOpts?.body as string);

        expect(bodyObj.duration_seconds).toBe(30);
        expect(bodyObj.content_id).toBe("test-content-id");
    });

    it("does not double-send when pagehide is followed by unmount", async () => {
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });

        const deferred = Promise.resolve(new Response(null, { status: 200 }));
        global.fetch = vi.fn((input) => {
            if (input === "/api/activity/anonymous-session") {
                return Promise.resolve(fresh());
            }

            return deferred;
        });

        const { unmount } = renderHook(() => useReadingTimer("test-content-id"));

        await act(async () => {
            vi.advanceTimersByTime(30 * 1000);
            window.dispatchEvent(new Event("pagehide"));
            unmount();
            await Promise.resolve();
        });

        expect(vi.mocked(fetch).mock.calls.filter((call) => call[0] === "/api/activity/log")).toHaveLength(1);
    });

    async function tick(seconds: number) {
        await act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });
    }

    it("shares a single session request, reuses the signed pair on reload and never flushes twice", async () => {
        const a = renderHook(() => useReadingTimer("a"));
        const b = renderHook(() => useReadingTimer("b"));
        await tick(8);
        await act(async () => { window.dispatchEvent(new Event("pagehide")); a.unmount(); b.unmount(); });
        renderHook(() => useReadingTimer("a"));
        await tick(60);
        const calls = vi.mocked(fetch).mock.calls;
        expect(calls.filter(([url]) => url === "/api/activity/anonymous-session")).toHaveLength(1);
        expect(calls[0][1]?.keepalive).toBe(true);
        expect(calls.slice(1).map(([, options]) => JSON.parse(String(options?.body)).duration_seconds)).toEqual([8, 8, 60]);
    });

    it.each(["expired", "mismatched", "missing", "malformed"])("never falls back to a %s token during a failed refresh", async kind => {
        const expiry = Date.now() + (kind === "expired" ? -1000 : 3600_000);
        localStorage.setItem("netflux_reader_visitor_id", visitor);
        localStorage.setItem("netflux_reader_visitor_token_expires_at", String(expiry));
        if (kind !== "missing") localStorage.setItem("netflux_reader_visitor_token",
            kind === "malformed" ? "corrupted" : token(kind === "mismatched" ? expiry + 1 : expiry));
        vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
        renderHook(() => useReadingTimer("item"));
        await tick(60);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(vi.mocked(fetch).mock.calls[0][0]).toBe("/api/activity/anonymous-session");
    });

    it("uses a valid in-flight session even if storage is blocked", async () => {
        for (const key of ["getItem", "setItem"] as const) vi.mocked(localStorage[key]).mockImplementation(() => { throw Error(); });
        renderHook(() => useReadingTimer("item"));
        await tick(60);
        expect(JSON.parse(String(getActivityLogFetchCall()[1]?.body)).visitor_id).toBe(visitor);
    });

    it("does not log after an incomplete session response", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(fetch).mockResolvedValueOnce(Response.json({ visitor_id: visitor, expires_at: Date.now() + 3600_000 }));
        renderHook(() => useReadingTimer("item"));
        await tick(60);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it.each([200, 400, 401, 403, 404, 409, 429, 503])("sends one request over 70 visible seconds for HTTP %s", async status => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(fetch).mockImplementation(async () => new Response(null, { status }));
        const view = renderHook(() => useReadingTimer("item", "user:a"));
        await tick(70);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(view.result.current.secondsRead).toBe(70);
        if (status >= 400 && status < 429) {
            await tick(360);
            view.unmount();
            expect(fetch).toHaveBeenCalledTimes(1);
        }
    });

    it.each(["seconds", "date"])("obeys Retry-After in %s through pagehide and bfcache restore", async format => {
        vi.setSystemTime(new Date("2026-12-27T00:00:00Z"));
        const after = format === "date" ? new Date(Date.now() + 150_000).toUTCString() : "90";
        vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": after } }));
        renderHook(() => useReadingTimer("item", "user:a"));
        await tick(70);
        window.dispatchEvent(new Event("pagehide"));
        window.dispatchEvent(new Event("pageshow"));
        await tick(79);
        expect(fetch).toHaveBeenCalledTimes(1);
        await tick(1);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)).duration_seconds).toBe(150);
        await tick(59);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("backs off session issuance and allows one recovery probe after a persistent outage", async () => {
        vi.mocked(fetch).mockImplementation(async () => new Response(null, { status: 503 }));
        renderHook(() => useReadingTimer("item"));
        await tick(104);
        expect(fetch).toHaveBeenCalledTimes(2);
        await tick(300);
        expect(fetch).toHaveBeenCalledTimes(3);
        vi.mocked(fetch).mockResolvedValueOnce(fresh()).mockResolvedValueOnce(Response.json({ success: true }));
        await tick(1);
        expect(JSON.parse(String(getActivityLogFetchCall()[1]?.body)).duration_seconds).toBe(405);
    });

    it("refreshes one explicitly rejected guest token without retrying forever", async () => {
        const rejected = () => Response.json({ error: { code: "FORBIDDEN", message: "Invalid anonymous activity session" } }, { status: 403 });
        vi.mocked(fetch).mockImplementation(async url => url === "/api/activity/anonymous-session" ? fresh() : rejected());
        renderHook(() => useReadingTimer("item"));
        await tick(300);
        expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
            "/api/activity/anonymous-session", "/api/activity/log", "/api/activity/anonymous-session", "/api/activity/log",
        ]);
        expect(localStorage.getItem("netflux_reader_visitor_token")).toBeNull();
    });

    it("never resubmits ambiguous seconds and resumes with new time when online", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.mocked(fetch).mockRejectedValueOnce(new TypeError("connection lost"));
        const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
        renderHook(() => useReadingTimer("item", "user:a"));
        await tick(60);
        online.mockReturnValue(false);
        await tick(79);
        expect(fetch).toHaveBeenCalledTimes(1);
        online.mockReturnValue(true);
        await tick(1);
        expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)).duration_seconds).toBe(80);
    });
});
