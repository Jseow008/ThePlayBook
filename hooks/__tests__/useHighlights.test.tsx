// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    HighlightConflictError,
    useCreateHighlight,
    useUpdateHighlight,
    useHighlights,
    useInfiniteHighlights,
    type HighlightsPage,
} from "@/hooks/useHighlights";

const { mockUser, mockSessionIdentity } = vi.hoisted(() => ({ mockUser: vi.fn(), mockSessionIdentity: vi.fn() }));
vi.mock("@/hooks/useAuthUser", () => ({
    useAuthUser: mockUser,
    useAuthSessionIdentity: mockSessionIdentity,
}));

function createWrapper() {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
                refetchOnWindowFocus: false,
            },
        },
    });

    return function Wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    };
}

describe("useHighlights", () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        mockUser.mockReturnValue({ id: "user-1" });
        mockSessionIdentity.mockReturnValue({ user: { id: "user-1" }, sessionEpoch: 0 });
        fetchMock.mockReset();
        fetchMock.mockResolvedValue({
            ok: true,
            json: async () => ({ data: [] }),
        });
        vi.stubGlobal("fetch", fetchMock);
    });

    it("does not request highlights for a guest or unresolved session", () => {
        mockSessionIdentity.mockReturnValue({ user: undefined, sessionEpoch: 0 });
        const { rerender } = renderHook(() => useHighlights("content-1"), { wrapper: createWrapper() });
        mockSessionIdentity.mockReturnValue({ user: null, sessionEpoch: 1 });
        rerender();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("limits optimistic notes and failed-save rollbacks to the originating account and session", async () => {
        const client = new QueryClient();
        const own = ["highlights", "item", 50, "user-1", 0];
        const other = ["highlights", "item", 50, "user-2", 0];
        const prior = ["highlights", "item", 50, "user-1", -1];
        const paged = ["highlights", "infinite", "user-2", 0, "item"];
        for (const key of [own, other, prior, paged]) client.setQueryData(key, []);
        let finish!: (response: Response) => void;
        fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
        const view = renderHook(() => useCreateHighlight(), {
            wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
        });
        act(() => view.result.current.mutate({
            content_item_id: "item", content_revision: null, highlighted_text: "Quote", note_body: "Private",
        }));
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(client.getQueryData(own)).toMatchObject([{ user_id: "user-1", note_body: "Private" }]);
        expect(client.getQueryData(other)).toEqual([]);
        expect(client.getQueryData(prior)).toEqual([]);
        mockSessionIdentity.mockReturnValue({ user: { id: "user-2" }, sessionEpoch: 1 });
        view.rerender();
        client.setQueryData(other, ["fresh"]);
        client.setQueryData(paged, ["fresh page"]);
        finish(new Response("{}", { status: 409 }));
        await waitFor(() => expect(view.result.current.isError).toBe(true));
        expect(client.getQueryData(own)).toEqual([]);
        expect(client.getQueryData(other)).toEqual(["fresh"]);
        expect(client.getQueryData(paged)).toEqual(["fresh page"]);
    });

    it("drops a late response carrying another account's rows", async () => {
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ data: [{ user_id: "user-2", note_body: "private" }] }) });
        const view = renderHook(() => useHighlights("content-1"), { wrapper: createWrapper() });
        await waitFor(() => expect(view.result.current.data).toEqual([]));
    });

    it("includes content item and limit query params when provided", async () => {
        renderHook(() => useHighlights("content-1", { limit: 50 }), {
            wrapper: createWrapper(),
        });

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(1);
        });

        const requestUrl = new URL(String(fetchMock.mock.calls[0]?.[0] ?? ""), "http://localhost");
        expect(requestUrl.pathname).toBe("/api/library/highlights");
        expect(requestUrl.searchParams.get("content_item_id")).toBe("content-1");
        expect(requestUrl.searchParams.get("limit")).toBe("50");
    });

    it("aborts and discards an in-flight page when the authenticated account changes", async () => {
        const pageFor = (id: string): HighlightsPage => ({
            data: [{
                id,
                user_id: id === "highlight-a" ? "user-1" : "user-2",
                content_revision: null, content_item_id: "content-1",
                segment_id: null,
                anchor_start: null,
                anchor_end: null,
                highlighted_text: `Highlight ${id}`,
                note_body: null,
                color: "yellow",
                created_at: "2026-09-18T00:00:00.000Z",
                updated_at: null,
                content_item: null,
                segment: null,
            }],
            nextCursor: null,
        });
        let resolveFirstResponse: ((value: { ok: boolean; json: () => Promise<HighlightsPage> }) => void) | undefined;
        let firstSignal: AbortSignal | undefined;
        fetchMock
            .mockImplementationOnce((_url: string, init?: RequestInit) => new Promise((resolve) => {
                firstSignal = init?.signal ?? undefined;
                resolveFirstResponse = resolve;
            }))
            .mockResolvedValueOnce({
                ok: true,
                json: async () => pageFor("highlight-b"),
            });

        const { result, rerender } = renderHook(() => useInfiniteHighlights(), { wrapper: createWrapper() });
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

        mockSessionIdentity.mockReturnValue({ user: { id: "user-2" }, sessionEpoch: 1 });
        rerender();

        await waitFor(() => expect(firstSignal?.aborted).toBe(true));
        resolveFirstResponse?.({
            ok: true,
            json: async () => pageFor("highlight-a"),
        });

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
            expect(result.current.data?.pages[0]?.data.map((highlight) => highlight.id)).toEqual(["highlight-b"]);
        });
        expect(result.current.data?.pages.flatMap((page) => page.data).map((highlight) => highlight.id)).not.toContain("highlight-a");
    });

    it("returns an existing disposition for an exact duplicate", async () => {
        fetchMock.mockResolvedValueOnce({
            ok: true,
            json: async () => ({
                data: { id: "highlight-existing", user_id: "user-1", content_item_id: "content-1" },
                disposition: "existing",
            }),
        });

        const { result } = renderHook(() => useCreateHighlight(), {
            wrapper: createWrapper(),
        });

        let response: Awaited<ReturnType<typeof result.current.mutateAsync>> | undefined;
        await act(async () => {
            response = await result.current.mutateAsync({
                content_revision: null, content_item_id: "content-1",
                segment_id: "segment-1",
                highlighted_text: "Duplicate",
                anchor_start: 0,
                anchor_end: 9,
            });
        });

        expect(response?.disposition).toBe("existing");
        expect(response?.highlight.id).toBe("highlight-existing");
    });

    it("exposes structured overlap conflicts to the reader UI", async () => {
        fetchMock.mockResolvedValueOnce({
            ok: false,
            json: async () => ({
                error: {
                    code: "CONFLICT",
                    message: "This selection overlaps an existing highlight.",
                    details: {
                        existing_highlight_id: "highlight-existing",
                        relationship: "contained",
                    },
                },
            }),
        });

        const { result } = renderHook(() => useCreateHighlight(), {
            wrapper: createWrapper(),
        });

        let caught: unknown;
        await act(async () => {
            try {
                await result.current.mutateAsync({
                    content_revision: null, content_item_id: "content-1",
                    segment_id: "segment-1",
                    highlighted_text: "Nested",
                    anchor_start: 4,
                    anchor_end: 10,
                });
            } catch (error) {
                caught = error;
            }
        });

        expect(caught).toBeInstanceOf(HighlightConflictError);
        expect((caught as HighlightConflictError).details).toEqual({
            existingHighlightId: "highlight-existing",
            relationship: "contained",
        });
    });

    const input = { content_item_id: "item", highlighted_text: "Passage", note_body: "Draft" };
    const row = { ...input, user_id: "user-1", id: "row", segment_id: null, anchor_start: null, anchor_end: null };

    it("blocks a simultaneous write and rejects an unrelated acknowledgement without replaying it", async () => {
        const pending = Promise.withResolvers<Response>();
        fetchMock.mockReturnValueOnce(pending.promise);
        const view = renderHook(() => useCreateHighlight(), { wrapper: createWrapper() });
        const first = view.result.current.mutateAsync(input);
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        await expect(view.result.current.mutateAsync(input)).rejects.toThrow("already in progress");
        pending.resolve(Response.json({ disposition: "created", data: { ...row, user_id: "other" } }));
        await expect(first).rejects.toThrow("Could not confirm save");
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([429, 503])("honors HTTP %s through manual retries while keeping account scopes separate", async status => {
        const now = vi.spyOn(Date, "now").mockReturnValue(1798329600000);
        try {
            const deadline = new Date(Date.now() + 90_000).toUTCString();
            fetchMock.mockResolvedValueOnce(new Response(null, { status, headers: { "Retry-After": deadline } }));
            const view = renderHook(() => useCreateHighlight(), { wrapper: createWrapper() });
            await expect(view.result.current.mutateAsync(input)).rejects.toThrow("90 seconds");
            now.mockReturnValue(1798329688000);
            await expect(view.result.current.mutateAsync(input)).rejects.toThrow("2 seconds");
            expect(fetchMock).toHaveBeenCalledTimes(1);
            mockSessionIdentity.mockReturnValue({ user: { id: "user-2" }, sessionEpoch: 1 });
            view.rerender();
            fetchMock.mockResolvedValueOnce(Response.json({ disposition: "created", data: { ...row, user_id: "user-2" } }));
            await expect(view.result.current.mutateAsync(input)).resolves.toMatchObject({ disposition: "created" });
            mockSessionIdentity.mockReturnValue({ user: { id: "user-1" }, sessionEpoch: 0 });
            view.rerender();
            now.mockReturnValue(1798329690000);
            fetchMock.mockResolvedValueOnce(Response.json({ disposition: "created", data: row }));
            await expect(view.result.current.mutateAsync(input)).resolves.toMatchObject({ disposition: "created" });
            expect(fetchMock).toHaveBeenCalledTimes(3);
        } finally { now.mockRestore(); }
    });

    it("keeps a rate-limited edit out of the network until its deadline", async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "20" } }));
        const view = renderHook(() => useUpdateHighlight(), { wrapper: createWrapper() });
        for (let i = 0; i < 2; i++) {
            await expect(view.result.current.mutateAsync({ id: "row", note_body: "Draft" })).rejects.toThrow("wait");
        }
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("uses the receipt for the active Reader without a second list request, then revalidates on return", async () => {
        const wrapper = createWrapper();
        const view = renderHook(() => ({
            create: useCreateHighlight(), title: useHighlights("item", { limit: 50 }),
            other: useHighlights("another", { limit: 50 }),
        }), { wrapper });
        await waitFor(() => expect(view.result.current.other.isSuccess && view.result.current.title.isSuccess).toBe(true));
        fetchMock.mockClear();
        fetchMock.mockResolvedValueOnce(Response.json({ disposition: "created", data: row }));
        await act(async () => { await view.result.current.create.mutateAsync(input); });
        await waitFor(() => expect(view.result.current.title.data).toMatchObject([{ id: "row", note_body: "Draft" }]));
        expect(view.result.current.other.data).toEqual([]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0][1].method).toBe("POST");
        view.unmount();
        fetchMock.mockResolvedValueOnce(Response.json({ data: [{ ...row, note_body: "Another tab" }] }));
        const next = renderHook(() => useHighlights("item", { limit: 50 }), { wrapper });
        await waitFor(() => expect(next.result.current.data?.[0]?.note_body).toBe("Another tab"));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("does not refetch or undo another save when a delayed create is rate limited", async () => {
        const pending = Promise.withResolvers<Response>();
        const view = renderHook(() => ({
            create: useCreateHighlight(), title: useHighlights("item", { limit: 50 }),
        }), { wrapper: createWrapper() });
        await waitFor(() => expect(view.result.current.title.isSuccess).toBe(true));
        fetchMock.mockClear();
        fetchMock.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(Response.json({ disposition: "created", data: row }));
        const first = view.result.current.create.mutateAsync({ ...input, anchor_start: 0, anchor_end: 3 });
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        await act(async () => { await view.result.current.create.mutateAsync(input); });
        pending.resolve(new Response(null, { status: 429 }));
        await expect(first).rejects.toThrow("wait");
        await waitFor(() => expect(view.result.current.title.data).toMatchObject([{ id: "row" }]));
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([403, 404, 429, 503])("does not automatically retry rejected or deferred list reads (%s)", async status => {
        fetchMock.mockImplementation(async () => new Response(null, { status, headers: { "Retry-After": "120" } }));
        const view = renderHook(() => useHighlights("item"), { wrapper: createWrapper() });
        await waitFor(() => expect(view.result.current.isError).toBe(true));
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
