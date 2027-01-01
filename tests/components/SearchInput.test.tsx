import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchFilterLink } from "@/components/ui/SearchFilterLink";
import { SearchInput } from "@/components/ui/SearchInput";
import { beginSearchJourney, resetSearchIdentity } from "@/lib/search-journey-measurement";

const { routerPushMock, routerReplaceMock } = vi.hoisted(() => ({
    routerPushMock: vi.fn(),
    routerReplaceMock: vi.fn(),
}));

const identity = vi.hoisted(() => ({ user: null as { id: string } | null | undefined }));
vi.mock("@/hooks/useAuthUser", () => ({ useAuthUser: () => identity.user }));

vi.mock("next/link", () => ({
    default: ({ href, prefetch, children }: { href: string; prefetch?: boolean; children: React.ReactNode }) =>
        <a href={href} data-prefetch={String(prefetch)}>{children}</a>,
    useLinkStatus: () => ({ pending: false }),
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        push: routerPushMock,
        replace: routerReplaceMock,
    }),
}));

describe("SearchInput", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetSearchIdentity();
        identity.user = null;
        vi.useRealTimers();
        window.history.replaceState(null, "", "/");
    });

    it("does not prefetch filter links carrying a reader's search term", () => {
        const link = (href: string) => <SearchFilterLink href={href} filterParam="type">Books</SearchFilterLink>;
        const view = render(link("/search?type=book"));
        const books = screen.getByRole("link", { name: "Books" });
        expect(books).toHaveAttribute("data-prefetch", "undefined");
        for (const href of ["/search?q=Previous&type=book", "/search?inside=1&q=Previous"]) {
            view.rerender(link(href));
            expect(books).toHaveAttribute("data-prefetch", "false");
            expect(books).toHaveAttribute("href", href);
        }
    });

    it("isolates an open dropdown across unresolved, guest and account changes", () => {
        const entries: Record<string, string> = {
            "netflux_recent_searches": "legacy",
            "netflux_recent_searches:v2:guest": "guest term",
            "netflux_recent_searches:v2:user:a": "private term",
        };
        vi.mocked(localStorage.getItem).mockImplementation(key => JSON.stringify([entries[key]]));
        identity.user = undefined;
        const view = render(<SearchInput />);
        fireEvent.focus(screen.getByRole("searchbox"));
        expect(screen.queryByText("Recent Searches")).toBeNull();
        identity.user = { id: "a" };
        view.rerender(<SearchInput />);
        expect(screen.getByText("private term")).toBeVisible();
        identity.user = { id: "b" };
        view.rerender(<SearchInput />);
        expect(screen.queryByText("Recent Searches")).toBeNull();
        identity.user = null;
        view.rerender(<SearchInput />);
        expect(screen.getByText("guest term")).toBeVisible();
        expect(screen.queryByText("private term")).toBeNull();
        expect(localStorage.getItem).not.toHaveBeenCalledWith("netflux_recent_searches");
    });

    it.each(["switch", "sign out", "sign in"])("drops the draft and pending navigation on %s", change => {
        vi.useFakeTimers();
        identity.user = change === "sign in" ? null : { id: "a" };
        window.history.replaceState(null, "", "/search");
        const view = render(<SearchInput inside={false} />);
        const field = screen.getByRole("searchbox");
        fireEvent.focus(field);
        fireEvent.change(field, { target: { value: "Old account" } });
        act(() => vi.advanceTimersByTime(500));
        identity.user = change === "sign out" ? null : { id: "b" };
        view.rerender(<SearchInput inside={false} />);
        expect(field).toHaveValue("");
        act(() => vi.advanceTimersByTime(800));
        expect(routerReplaceMock).not.toHaveBeenCalled();
        fireEvent.submit(field.closest("form")!);
        expect(localStorage.setItem).not.toHaveBeenCalled();
        expect(routerPushMock).toHaveBeenLastCalledWith("/search");
        fireEvent.click(screen.getByRole("checkbox"));
        expect(routerPushMock).toHaveBeenLastCalledWith("/search?inside=1", { scroll: false });
    });

    it("discards settled and in-flight queries and ignores a late route on account replacement", () => {
        vi.useFakeTimers();
        identity.user = { id: "a" };
        window.history.replaceState(null, "", "/search?q=Settled");
        const view = render(<SearchInput initialQuery="Settled" inside={false} />);
        const field = screen.getByRole("searchbox");
        fireEvent.change(field, { target: { value: "Pending" } });
        act(() => vi.advanceTimersByTime(650));
        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=Pending");
        identity.user = undefined;
        view.rerender(<SearchInput initialQuery="Settled" inside={false} />);
        identity.user = { id: "b" };
        view.rerender(<SearchInput initialQuery="Settled" inside={false} />);
        expect(routerReplaceMock).toHaveBeenLastCalledWith("/search");
        view.rerender(<SearchInput initialQuery="Pending" inside={false} />);
        expect(field).toHaveValue("");
        window.history.replaceState(null, "", "/search");
        view.rerender(<SearchInput inside={false} />);
        fireEvent.click(screen.getByRole("checkbox"));
        expect(routerPushMock).toHaveBeenLastCalledWith("/search?inside=1", { scroll: false });
        fireEvent.change(field, { target: { value: "New account" } });
        fireEvent.submit(field.closest("form")!);
        expect(localStorage.setItem).toHaveBeenLastCalledWith("netflux_recent_searches:v2:user:b", '["New account"]');
    });

    it("keeps a typed draft through bootstrap and a same-reader refresh", () => {
        vi.useFakeTimers();
        identity.user = undefined;
        const view = render(<SearchInput />);
        const field = screen.getByRole("searchbox");
        fireEvent.change(field, { target: { value: "Still mine" } });
        for (const user of [{ id: "a" }, undefined, { id: "a" }]) {
            identity.user = user;
            view.rerender(<SearchInput />);
        }
        expect(field).toHaveValue("Still mine");
        act(() => vi.advanceTimersByTime(610));
        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=Still+mine");
    });

    it("still navigates when storage is disabled", () => {
        vi.mocked(localStorage.getItem).mockImplementationOnce(() => { throw new Error("blocked"); });
        vi.mocked(localStorage.setItem).mockImplementationOnce(() => { throw new Error("blocked"); });
        render(<SearchInput />);
        const input = screen.getByRole("searchbox");
        fireEvent.change(input, { target: { value: "Books" } });
        fireEvent.submit(input.closest("form")!);
        expect(routerPushMock).toHaveBeenCalledWith("/search?q=Books");
        // End the simulated navigation before the next filter test.
        window.history.replaceState(null, "", "/search");
        beginSearchJourney("/search", "query", "clear");
    });

    it("enables passage search with the current query and filters and drops the old cursor", () => {
        window.history.replaceState(null, "", "/search?q=God&type=book&cursor=old");
        render(<SearchInput initialQuery="God" type="book" inside={false} />);
        fireEvent.click(screen.getByRole("checkbox", { name: "Search inside summaries" }));
        expect(routerPushMock).toHaveBeenCalledWith("/search?inside=1&q=God&type=book", { scroll: false });
    });

    it("shows recent searches on focus when local storage has entries", async () => {
        vi.mocked(window.localStorage.getItem).mockReturnValue(JSON.stringify(["Deep Work", "Atomic Habits"]));

        render(<SearchInput />);

        const input = screen.getByPlaceholderText("Search by title or author...");
        fireEvent.focus(input);

        await waitFor(() => {
            expect(screen.getByText("Recent Searches")).toBeInTheDocument();
        });

        expect(screen.getByText("Deep Work")).toBeInTheDocument();
        expect(screen.getByText("Atomic Habits")).toBeInTheDocument();
    });

    it("keeps recent-search navigation working from the dropdown", async () => {
        vi.mocked(window.localStorage.getItem).mockReturnValue(JSON.stringify(["Deep Work"]));

        render(<SearchInput />);

        const input = screen.getByPlaceholderText("Search by title or author...");
        fireEvent.focus(input);

        const recentSearchButton = await screen.findByRole("button", { name: /^deep work$/i });
        fireEvent.click(recentSearchButton);

        expect(routerPushMock).toHaveBeenCalledWith("/search?q=Deep+Work");
        expect(window.localStorage.setItem).toHaveBeenCalledWith(
            "netflux_recent_searches:v2:guest",
            JSON.stringify(["Deep Work"])
        );
    });

    it("keeps recent searches selectable after Clear immediately refocuses a blurred input", () => {
        vi.useFakeTimers();
        vi.mocked(window.localStorage.getItem).mockReturnValue(JSON.stringify(["Deep Work"]));
        render(<SearchInput initialQuery="Deep Work" type="book" />);
        const input = screen.getByRole("searchbox");
        const clear = screen.getByRole("button", { name: "Clear search" });

        act(() => { input.focus(); });
        // A native pointer click focuses Clear before its click handler refocuses the input.
        act(() => { clear.focus(); });
        fireEvent.click(clear);
        expect(input).toHaveFocus();
        expect(input).toHaveValue("");
        expect(routerReplaceMock).toHaveBeenCalledWith("/search?type=book");

        act(() => { vi.advanceTimersByTime(250); });
        expect(input).toHaveFocus();
        const recent = screen.getByRole("button", { name: "Deep Work" });
        fireEvent.click(recent);
        expect(routerPushMock).toHaveBeenCalledWith("/search?q=Deep+Work&type=book");
    });

    it("still delays closing on genuine blur so a recent search can be selected", () => {
        vi.useFakeTimers();
        vi.mocked(window.localStorage.getItem).mockReturnValue(JSON.stringify(["Deep Work"]));
        render(<><SearchInput /><button type="button">Outside</button></>);
        const input = screen.getByRole("searchbox");
        act(() => { input.focus(); });
        act(() => { screen.getByRole("button", { name: "Outside" }).focus(); });
        act(() => { vi.advanceTimersByTime(199); });
        expect(screen.getByRole("button", { name: "Deep Work" })).toBeVisible();
        act(() => { vi.advanceTimersByTime(1); });
        expect(screen.queryByText("Recent Searches")).not.toBeInTheDocument();
    });

    it("preserves the selected type when clearing an active query", () => {
        render(<SearchInput initialQuery="Deep Work" type="book" />);

        fireEvent.click(screen.getByRole("button", { name: /clear search/i }));

        expect(routerReplaceMock).toHaveBeenCalledWith("/search?type=book");
    });

    it("keeps the dropdown open when removing a recent search", async () => {
        vi.mocked(window.localStorage.getItem).mockReturnValue(
            JSON.stringify(["Deep Work", "Atomic Habits", "Outlive", "The Almanack", "Essentialism"])
        );

        render(<SearchInput />);

        const input = screen.getByPlaceholderText("Search by title or author...");
        fireEvent.focus(input);

        await screen.findByText("Recent Searches");

        const removeButton = screen.getByRole("button", { name: /remove atomic habits from recent searches/i });

        fireEvent.mouseDown(removeButton);
        fireEvent.click(removeButton);

        expect(screen.getByText("Recent Searches")).toBeInTheDocument();
        expect(screen.queryByText("Atomic Habits")).not.toBeInTheDocument();
        expect(screen.getByText("Deep Work")).toBeInTheDocument();
        expect(screen.getByText("Outlive")).toBeInTheDocument();
        expect(screen.getByText("The Almanack")).toBeInTheDocument();
        expect(screen.getByText("Essentialism")).toBeInTheDocument();
        expect(routerPushMock).not.toHaveBeenCalled();
        expect(window.localStorage.setItem).toHaveBeenCalledWith(
            "netflux_recent_searches:v2:guest",
            JSON.stringify(["Deep Work", "Outlive", "The Almanack", "Essentialism"])
        );
    });

    it("syncs the input value when the route-provided query changes", () => {
        const view = render(<SearchInput initialQuery="Deep Work" />);
        const input = screen.getByRole("searchbox");

        expect(input).toHaveValue("Deep Work");

        view.rerender(<SearchInput initialQuery="Atomic Habits" />);

        expect(input).toHaveValue("Atomic Habits");
    });

    it("keeps the focused draft when an older route query arrives", () => {
        const view = render(<SearchInput initialQuery="fo" />);
        const input = screen.getByRole("searchbox");

        fireEvent.focus(input);
        fireEvent.change(input, {
            target: { value: "focus" },
        });

        view.rerender(<SearchInput initialQuery="foc" />);

        expect(input).toHaveValue("focus");
    });

    it("keeps the latest requested query when a stale route update arrives after blur", async () => {
        vi.useFakeTimers();

        const view = render(<SearchInput />);
        const input = screen.getByRole("searchbox");

        fireEvent.focus(input);
        fireEvent.change(input, {
            target: { value: "focus" },
        });

        await act(async () => {
            vi.advanceTimersByTime(600);
        });

        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=focus");

        fireEvent.blur(input);
        view.rerender(<SearchInput initialQuery="fo" />);

        expect(input).toHaveValue("focus");

        view.rerender(<SearchInput initialQuery="focus" />);

        expect(input).toHaveValue("focus");
    });

    it("uses replace for debounced query changes so typing does not spam browser history", async () => {
        vi.useFakeTimers();

        render(<SearchInput />);

        fireEvent.change(screen.getByRole("searchbox"), {
            target: { value: "Focus" },
        });

        await act(async () => {
            vi.advanceTimersByTime(599);
        });

        expect(routerReplaceMock).not.toHaveBeenCalled();

        await act(async () => {
            vi.advanceTimersByTime(1);
        });

        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=Focus");
        expect(routerPushMock).not.toHaveBeenCalled();
    });

    it("does not let a delayed query navigation undo a newer type selection", async () => {
        vi.useFakeTimers();
        window.history.replaceState(null, "", "/search?q=Disney&type=podcast");
        const view = render(<SearchInput initialQuery="Disney" type="podcast" />);
        const input = screen.getByRole("searchbox");

        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: "Google" } });
        beginSearchJourney("/search?q=Google&type=book", "filter", "link", "type");
        fireEvent.blur(input);
        view.rerender(<SearchInput initialQuery="Disney" type="book" />);
        expect(input).toHaveValue("Google");

        await act(async () => { vi.advanceTimersByTime(600); });
        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=Google&type=book");
    });

    it("does not overwrite a newer focused draft when an older debounced route finishes", async () => {
        vi.useFakeTimers();

        const view = render(<SearchInput />);
        const input = screen.getByRole("searchbox");

        fireEvent.focus(input);
        fireEvent.change(input, {
            target: { value: "focus" },
        });

        await act(async () => {
            vi.advanceTimersByTime(600);
        });

        expect(routerReplaceMock).toHaveBeenCalledWith("/search?q=focus");

        fireEvent.change(input, {
            target: { value: "focu" },
        });

        view.rerender(<SearchInput initialQuery="focus" />);

        expect(input).toHaveValue("focu");
    });

    it("removes the query from the URL when the user deletes the last character", async () => {
        vi.useFakeTimers();

        render(<SearchInput initialQuery="Focus" type="book" />);

        fireEvent.change(screen.getByRole("searchbox"), {
            target: { value: "" },
        });

        await act(async () => {
            vi.advanceTimersByTime(600);
        });

        expect(routerReplaceMock).toHaveBeenCalledWith("/search?type=book");
    });

    it("ignores malformed recent-search storage without breaking the dropdown", async () => {
        vi.mocked(window.localStorage.getItem).mockReturnValue(JSON.stringify({ recent: ["Deep Work"] }));

        render(<SearchInput />);

        const input = screen.getByPlaceholderText("Search by title or author...");
        fireEvent.focus(input);

        await waitFor(() => {
            expect(screen.queryByText("Recent Searches")).not.toBeInTheDocument();
        });

        fireEvent.change(input, {
            target: { value: "Focus" },
        });

        fireEvent.submit(input.closest("form")!);

        expect(routerPushMock).toHaveBeenCalledWith("/search?q=Focus");
    });
});
