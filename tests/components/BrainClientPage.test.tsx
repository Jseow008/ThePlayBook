import { useLayoutEffect } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrainClientPage } from "@/app/(public)/notes/client-page";
import type { FetchStatus } from "@tanstack/react-query";
import type { HighlightsPage } from "@/hooks/useHighlights";
import { vi } from "vitest";

const {
    deleteHighlightMock,
    updateHighlightMock,
    deleteReflectionMock,
    updateReflectionMock,
    retryHighlightsMock,
    retryReflectionsMock,
    fetchNextPageMock,
    useInfiniteHighlightsMock,
    toastSuccessMock,
    toastErrorMock,
    infiniteHighlightsState,
    searchParamsState,
    mediaQueryState,
    reflectionsState,
    panelLifecycle,
} = vi.hoisted(() => ({
    panelLifecycle: { registerOnMount: false, mounts: 0, unmounts: 0, context: "opening-context-0123456789" },
    deleteHighlightMock: vi.fn(),
    updateHighlightMock: vi.fn(),
    deleteReflectionMock: vi.fn(),
    updateReflectionMock: vi.fn(),
    retryHighlightsMock: vi.fn(),
    retryReflectionsMock: vi.fn(),
    fetchNextPageMock: vi.fn(),
    useInfiniteHighlightsMock: vi.fn(),
    toastSuccessMock: vi.fn(),
    toastErrorMock: vi.fn(),
    infiniteHighlightsState: {
        value: {
            data: undefined as
                | {
                    pages: HighlightsPage[];
                    pageParams: Array<string | null>;
                }
                | undefined,
            fetchNextPage: vi.fn(),
            hasNextPage: false,
            isFetchingNextPage: false,
            isLoading: false,
            isError: false,
            isPending: false,
            fetchStatus: "idle" as FetchStatus,
            errorUpdatedAt: 0,
        },
    },
    searchParamsState: {
        value: "",
    },
    mediaQueryState: {
        value: {
            isNotesAskSidebarAvailable: true,
        },
    },
    reflectionsState: {
        value: [] as Array<Record<string, unknown>>,
        isLoading: false,
        isError: false,
        isPending: false,
        fetchStatus: "idle" as FetchStatus,
        errorUpdatedAt: 0,
    },
}));

const notesAskPanelMock = vi.fn();
const routerReplaceMock = vi.fn();
const routerPushMock = vi.fn();
function setQuerySnapshot(value: string) {
    searchParamsState.value = value;
    window.history.replaceState(window.history.state, "", value ? `/notes?${value}` : "/notes");
}

const insightState = vi.hoisted(() => ({ failed: false }));
vi.mock("@/hooks/useInsights", () => ({
    useInsights: () => ({ rows: [], count: 0, loading: false, failed: insightState.failed }),
}));

vi.mock("@/hooks/useHighlights", () => ({
    useInfiniteHighlights: (...args: unknown[]) => {
        useInfiniteHighlightsMock(...args);
        return { ...infiniteHighlightsState.value, refetch: retryHighlightsMock };
    },
    useDeleteHighlight: () => ({
        mutateAsync: deleteHighlightMock,
        isPending: false,
    }),
    useUpdateHighlight: () => ({
        mutateAsync: updateHighlightMock,
        isPending: false,
    }),
}));

vi.mock("@/hooks/useReflections", () => ({
    useReflections: () => ({
        ...reflectionsState,
        data: reflectionsState.value,
        refetch: retryReflectionsMock,
    }),
    useDeleteReflection: () => ({
        mutateAsync: deleteReflectionMock,
        isPending: false,
    }),
    useUpdateReflection: () => ({
        mutateAsync: updateReflectionMock,
        isPending: false,
    }),
}));

vi.mock("@/hooks/useMediaQuery", () => ({
    useMediaQuery: () => mediaQueryState.value.isNotesAskSidebarAvailable,
}));

vi.mock("sonner", () => ({
    toast: {
        success: toastSuccessMock,
        error: toastErrorMock,
    },
}));

vi.mock("@/components/notes/NotesAskPanel", () => ({
    NotesAskPanel: (props: any) => {
        const { contextId, onContextReady } = props;
        useLayoutEffect(() => {
            panelLifecycle.mounts++;
            return () => { panelLifecycle.unmounts++; };
        }, []);
        useLayoutEffect(() => {
            if (panelLifecycle.registerOnMount) onContextReady(contextId ?? panelLifecycle.context);
        }, [contextId, onContextReady]);
        notesAskPanelMock(props);
        return <div data-testid="notes-ask-panel">Notes AI Panel</div>;
    },
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({
        replace: routerReplaceMock,
        push: routerPushMock,
    }),
    usePathname: () => "/notes",
    useSearchParams: () => new URLSearchParams(searchParamsState.value),
}));

describe("BrainClientPage", () => {
    const initialPage: HighlightsPage = {
        data: [
            {
                id: "highlight-1",
                user_id: "user-1",
                content_revision: null, content_item_id: "content-1",
                segment_id: "seg-1",
                highlighted_text: "The highlighted passage",
                note_body: "?",
                color: "blue",
                anchor_start: 0,
                anchor_end: 10,
                created_at: "2026-03-11T12:00:00.000Z",
                updated_at: null,
                content_item: {
                    id: "content-1",
                    title: "Can't Hurt Me",
                    author: "David Goggins",
                    cover_image_url: "https://example.com/cover-1.jpg",
                },
                segment: {
                    id: "seg-1",
                    title: "Introduction",
                },
            },
            {
                id: "highlight-2",
                user_id: "user-1",
                content_revision: null, content_item_id: "content-2",
                segment_id: "seg-2",
                highlighted_text: "A second highlight",
                note_body: null,
                color: "yellow",
                anchor_start: 20,
                anchor_end: 30,
                created_at: "2026-03-10T12:00:00.000Z",
                updated_at: null,
                content_item: {
                    id: "content-2",
                    title: "12 Rules for Life",
                    author: "Jordan Peterson",
                    cover_image_url: null,
                },
                segment: {
                    id: "seg-2",
                    title: "Chapter 1",
                },
            },
            {
                id: "highlight-3",
                user_id: "user-1",
                content_revision: null, content_item_id: "content-1",
                segment_id: "seg-3",
                highlighted_text: "Whitespace note highlight",
                note_body: "   ",
                color: "green",
                anchor_start: 40,
                anchor_end: 55,
                created_at: "2026-03-09T12:00:00.000Z",
                updated_at: null,
                content_item: {
                    id: "content-1",
                    title: "Can't Hurt Me",
                    author: "David Goggins",
                    cover_image_url: "https://example.com/cover-1.jpg",
                },
                segment: {
                    id: "seg-3",
                    title: "Chapter 3",
                },
            },
        ],
        nextCursor: "2026-03-09T12:00:00.000Z",
    };

    beforeEach(() => {
        insightState.failed = false;
        vi.clearAllMocks();
        notesAskPanelMock.mockClear();
        routerReplaceMock.mockClear();
        routerPushMock.mockClear();
        setQuerySnapshot("");
        Object.assign(panelLifecycle, { registerOnMount: false, mounts: 0, unmounts: 0 });
        mediaQueryState.value = {
            isNotesAskSidebarAvailable: true,
        };
        Object.assign(reflectionsState, {
            value: [], isLoading: false, isError: false, isPending: false, fetchStatus: "idle", errorUpdatedAt: 0,
        });
        document.body.style.overflow = "";
        window.history.replaceState(null, "", "/notes");
        fetchNextPageMock.mockResolvedValue(undefined);
        infiniteHighlightsState.value = {
            data: {
                pages: [initialPage],
                pageParams: [null],
            },
            fetchNextPage: fetchNextPageMock,
            hasNextPage: true,
            isFetchingNextPage: false,
            isLoading: false,
            isError: false,
            isPending: false,
            fetchStatus: "idle",
            errorUpdatedAt: 0,
        };
    });

    it.each([false, true])("uses sized delivery for note and reflection thumbnails (sidebar=%s)", (sidebar) => {
        vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test.supabase.co");
        try {
            mediaQueryState.value.isNotesAskSidebarAvailable = sidebar;
            const src = "https://test.supabase.co/storage/v1/object/public/media/covers/cover.jpg";
            const page = { ...initialPage, data: initialPage.data.map(item => ({ ...item,
                content_item: item.content_item ? { ...item.content_item, cover_image_url: src } : null,
            })) };
            infiniteHighlightsState.value.data = { pages: [page], pageParams: [null] };
            reflectionsState.value = [{ id: "reflection-cover", user_id: "user-1", content_revision: null, content_item_id: "content-1",
                prompt: "Test question", reflection_text: "Synthetic reflection", created_at: "2026-03-12T12:00:00.000Z",
                updated_at: null, content_item: { id: "content-1", title: "Test title", author: null, cover_image_url: src } }];
            const { container } = render(<BrainClientPage initialPage={page} />);
            const images = Array.from(container.querySelectorAll("img"));
            expect(images.length).toBeGreaterThanOrEqual(4);
            for (const image of images) {
                const url = new URL(image.getAttribute("src")!, "http://localhost");
                expect(url.pathname).toBe("/api/media/cover");
                expect(url.searchParams.get("file")).toBe("cover.jpg");
                expect(image.getAttribute("srcset")).not.toContain("/_next/image");
            }
        } finally { vi.unstubAllEnvs(); }
    });

    it.each([
        { type: "all", highlightError: false, reflectionError: true, highlightRetries: 0, reflectionRetries: 1 },
        { type: "all", highlightError: true, reflectionError: false, highlightRetries: 1, reflectionRetries: 0 },
        { type: "all", highlightError: true, reflectionError: true, highlightRetries: 1, reflectionRetries: 1 },
        { type: "note", highlightError: false, reflectionError: true, highlightRetries: 0, reflectionRetries: 0 },
        { type: "reflection", highlightError: true, reflectionError: true, highlightRetries: 0, reflectionRetries: 1 },
    ])("retries only failed queries in scope for $type ($highlightError/$reflectionError)", ({
        type, highlightError, reflectionError, highlightRetries, reflectionRetries,
    }) => {
        setQuerySnapshot(`item=content-1&type=${type}`);
        infiniteHighlightsState.value.isError = highlightError;
        reflectionsState.isError = reflectionError;
        render(<BrainClientPage initialPage={initialPage} />);

        if (highlightRetries || reflectionRetries) {
            fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        } else {
            expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
            expect(screen.getByRole("link", { name: /note from introduction/i })).toBeInTheDocument();
        }
        expect(retryHighlightsMock).toHaveBeenCalledTimes(highlightRetries);
        expect(retryReflectionsMock).toHaveBeenCalledTimes(reflectionRetries);
    });

    it("distinguishes failed initial reflection loading from a successful empty response", () => {
        setQuerySnapshot("type=reflection");
        reflectionsState.isPending = true;
        const { rerender } = render(<BrainClientPage initialPage={initialPage} initialReflections={null} />);
        expect(screen.getByRole("status", { name: "Loading notes" })).toBeInTheDocument();
        expect(screen.queryByText("No notes found")).not.toBeInTheDocument();

        reflectionsState.isPending = false;
        reflectionsState.isError = true;
        reflectionsState.errorUpdatedAt = 1;
        rerender(<BrainClientPage initialPage={initialPage} initialReflections={null} />);
        expect(screen.getByText(/couldn’t load reflections/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(retryReflectionsMock).toHaveBeenCalledTimes(1);

        reflectionsState.isError = false;
        reflectionsState.isPending = true;
        reflectionsState.isLoading = true;
        reflectionsState.fetchStatus = "fetching";
        rerender(<BrainClientPage initialPage={initialPage} initialReflections={null} />);
        expect(screen.getByRole("button", { name: "Retrying…" })).toBeDisabled();

        reflectionsState.isPending = false;
        reflectionsState.isLoading = false;
        reflectionsState.fetchStatus = "idle";
        rerender(<BrainClientPage initialPage={initialPage} initialReflections={null} />);
        expect(screen.getByText("No notes found")).toBeInTheDocument();
    });

    it("does not report an empty library when saved replies fail in All", () => {
        const empty = { data: [], nextCursor: null };
        infiniteHighlightsState.value.data = { pages: [empty], pageParams: [null] };
        insightState.failed = true;
        const view = render(<BrainClientPage initialPage={empty} />);
        expect(screen.getByText(/Couldn’t load AI insights/)).toBeVisible();
        expect(screen.queryByText("No notes found")).toBeNull();
        insightState.failed = false;
        view.rerender(<BrainClientPage initialPage={empty} />);
        expect(screen.getByText("No notes found")).toBeVisible();
    });

    it("keeps the five type filters in reading order without a horizontal scroll container", () => {
        render(<BrainClientPage initialPage={initialPage} />);
        const row = screen.getAllByRole("group", { name: "Filter saved items by type" })[0];
        expect(row).not.toHaveClass("overflow-x-auto");
        const buttons = Array.from(row.querySelectorAll("button"));
        expect(buttons.map(button => button.textContent)).toEqual(["All", "Notes", "Highlights", "Reflections", "AI insights"]);
        fireEvent.click(buttons[4]);
        expect(buttons[4]).toHaveAttribute("aria-pressed", "true");
    });

    it("keeps secondary actions in the mobile menu and disarms delete on Escape", () => {
        mediaQueryState.value.isNotesAskSidebarAvailable = false;
        render(<BrainClientPage initialPage={initialPage} />);
        const more = screen.getByRole("button", { name: /More options for Introduction/i });
        expect(screen.queryByLabelText("Delete note")).not.toBeInTheDocument();
        fireEvent.click(more);
        expect(screen.getByRole("menuitem", { name: "Copy with source" })).toHaveFocus();
        const remove = screen.getByRole("menuitem", { name: "Delete note" });
        fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
        expect(remove).toHaveFocus();
        fireEvent.click(remove);
        expect(screen.getByRole("menuitem", { name: "Confirm delete note" })).toBeVisible();
        fireEvent.keyDown(remove, { key: "Escape" });
        expect(more).toHaveFocus();
        fireEvent.click(more);
        expect(screen.getByRole("menuitem", { name: "Delete note" })).toBeVisible();
        expect(deleteHighlightMock).not.toHaveBeenCalled();
    });

    it("renders list rows with note hierarchy and jump links", () => {
        render(<BrainClientPage initialPage={initialPage} />);
        const searchFields = screen.getAllByRole("textbox", { name: "Search notes, highlights, sources, sections" });
        expect(searchFields).toHaveLength(2);
        expect(searchFields[0]).toHaveAttribute("placeholder", "Search notes");

        expect(screen.getByRole("link", { name: /note from introduction/i })).toHaveAttribute(
            "href",
            "/read/content-1/can-t-hurt-me?highlightId=highlight-1"
        );
        expect(screen.getByText("?")).toBeInTheDocument();
        expect(screen.getByText("Introduction")).toBeInTheDocument();
        expect(screen.getByText("Note")).toBeInTheDocument();
        expect(screen.getAllByText("Highlight").length).toBeGreaterThan(0);
        expect(screen.queryByText("   ")).not.toBeInTheDocument();
        expect(screen.getAllByRole("link", { name: "Open passage" }).map(link => link.getAttribute("href"))).toEqual([
            "/read/content-1/can-t-hurt-me?highlightId=highlight-1",
            "/read/content-2/12-rules-for-life?highlightId=highlight-2",
            "/read/content-1/can-t-hurt-me?highlightId=highlight-3",
        ]);
    });

    it.each([true, false])("retains replacement source links from fresh data and remounts (desktop=%s)", (desktop) => {
        mediaQueryState.value.isNotesAskSidebarAvailable = desktop;
        const thought = "Keep the original thought.\nAnd this exact second line.";
        const original = {
            ...initialPage.data[0],
            content_item: { id: "original-edition", title: "Original saved edition", author: null, cover_image_url: null },
            content_revision: null, content_item_id: "original-edition", segment: null,
            note_body: thought, source_replaced: true,
        };
        const unavailable = { ...initialPage.data[2], content_item: null, segment: null, source_replaced: false };
        const freshPage: HighlightsPage = { data: [original, initialPage.data[1], unavailable], nextCursor: null };
        infiniteHighlightsState.value.data = { pages: [freshPage], pageParams: [null] };

        function assertSourceLink() {
            const href = "/read/original-edition/original-saved-edition?highlightId=highlight-1";
            expect(screen.getByRole("heading", { name: "Original saved edition" })).toBeInTheDocument();
            expect(screen.getByRole("link", { name: "View source" })).toHaveAttribute("href", href);
            expect(screen.getByRole("link", { name: "Note from Original saved edition" })).toHaveAttribute("href", href);
            expect(screen.getAllByRole("link", { name: "Open passage" })).toHaveLength(1);
            expect(screen.getByRole("heading", { name: "Saved passage" })).toBeInTheDocument();
            expect(screen.getByText(/Keep the original thought/).textContent).toBe(thought);
        }

        const first = render(<BrainClientPage initialPage={freshPage} />);
        assertSourceLink();
        first.unmount();
        render(<BrainClientPage initialPage={freshPage} />);
        assertSourceLink();
        expect(original.content_item_id).toBe("original-edition");
        expect(original.highlighted_text).toBe(initialPage.data[0].highlighted_text);
    });

    it("uses the shared notes card style for reflections while preserving their identity", () => {
        reflectionsState.value = [{
            id: "reflection-1",
            user_id: "user-1",
            content_revision: null, content_item_id: "content-1",
            prompt: "What idea do you want to remember from this?",
            reflection_text: "Choose the work that matters, even when the comfortable option is to stop.",
            created_at: "2026-03-12T12:00:00.000Z",
            updated_at: null,
            content_item: {
                id: "content-1",
                title: "Can't Hurt Me",
                author: "David Goggins",
                cover_image_url: "https://example.com/cover-1.jpg",
            },
        }];

        render(<BrainClientPage initialPage={initialPage} />);

        const reflectionText = screen.getByText(/choose the work that matters/i);
        expect(screen.getByText("Your reflection")).toBeInTheDocument();
        expect(screen.getByText("Reflection")).toBeInTheDocument();
        expect(reflectionText.closest(".group")).toHaveClass("bg-background/30", "ring-white/8");
    });

    it.each(["item=content-1", "item=content-1&type=reflection"])("shows retained original reflections through %s", (query) => {
        setQuerySnapshot(query);
        reflectionsState.value = [
            { id: "old-reflection", user_id: "user-1", content_revision: null, content_item_id: "content-1",
                prompt: "What stayed with you?", reflection_text: "Retained original reflection",
                created_at: "2026-03-12T12:00:00.000Z", updated_at: null, content_item: null },
            { id: "other-reflection", user_id: "user-1", content_revision: null, content_item_id: "content-2",
                prompt: "Other", reflection_text: "Unrelated reflection",
                created_at: "2026-03-12T12:00:00.000Z", updated_at: null, content_item: null },
        ];
        render(<BrainClientPage initialPage={initialPage} />);
        expect(screen.getByText("Retained original reflection")).toBeInTheDocument();
        expect(screen.queryByText("Unrelated reflection")).not.toBeInTheDocument();
        expect(screen.queryByText("Reflection search is not available yet")).not.toBeInTheDocument();
    });

    it("lets users edit and delete a reflection from the notes page", async () => {
        reflectionsState.value = [{
            id: "reflection-1",
            user_id: "user-1",
            content_revision: null, content_item_id: "content-1",
            prompt: "What idea do you want to remember from this?",
            reflection_text: "Original reflection",
            created_at: "2026-03-12T12:00:00.000Z",
            updated_at: null,
            content_item: {
                id: "content-1",
                title: "Can't Hurt Me",
                author: "David Goggins",
                cover_image_url: "https://example.com/cover-1.jpg",
            },
        }];
        updateReflectionMock.mockResolvedValue({ id: "reflection-1" });
        deleteReflectionMock.mockResolvedValue(undefined);

        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.click(screen.getByLabelText("Edit reflection"));
        fireEvent.change(screen.getByLabelText("Your reflection"), {
            target: { value: "Updated reflection" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => {
            expect(updateReflectionMock).toHaveBeenCalledWith({
                id: "reflection-1",
                reflection_text: "Updated reflection",
            });
        });

        fireEvent.click(screen.getByLabelText("Delete reflection"));
        fireEvent.click(screen.getByLabelText("Confirm delete reflection"));

        await waitFor(() => {
            expect(deleteReflectionMock).toHaveBeenCalledWith("reflection-1");
        });
    });

    it("sends search, type, and color to the server query before paging and supports inline two-step deletion", async () => {
        deleteHighlightMock.mockResolvedValue("highlight-1");

        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], {
            target: { value: "second" },
        });
        await waitFor(() => {
            expect(useInfiniteHighlightsMock).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ query: "second" }));
        });

        fireEvent.click(screen.getAllByRole("button", { name: "Notes" })[0]);
        expect(useInfiniteHighlightsMock).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ itemType: "note" }));

        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], {
            target: { value: "" },
        });
        fireEvent.click(screen.getAllByRole("button", { name: "All" })[0]);
        fireEvent.change(screen.getAllByDisplayValue("All colors")[0], {
            target: { value: "blue" },
        });

        expect(useInfiniteHighlightsMock).toHaveBeenLastCalledWith(undefined, expect.objectContaining({ color: "blue" }));

        fireEvent.click(screen.getByLabelText("Delete note"));

        expect(deleteHighlightMock).not.toHaveBeenCalled();

        fireEvent.click(screen.getByLabelText("Confirm delete note"));

        await waitFor(() => {
            expect(deleteHighlightMock).toHaveBeenCalledWith("highlight-1");
        });
    });

    it("hides and clears the color filter when reflections are selected", () => {
        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.change(screen.getAllByLabelText("Filter highlights by color")[0], {
            target: { value: "blue" },
        });
        fireEvent.click(screen.getAllByRole("button", { name: "Reflections" })[0]);

        expect(screen.queryByLabelText("Filter highlights by color")).not.toBeInTheDocument();

        fireEvent.click(screen.getAllByRole("button", { name: "Highlights" })[0]);
        expect(screen.getAllByLabelText("Filter highlights by color")[0]).toHaveValue("all");
    });

    it("does not render a retained highlights cache in the Reflections view", () => {
        reflectionsState.value = [{
            id: "reflection-1",
            user_id: "user-1",
            content_revision: null, content_item_id: "content-1",
            prompt: "What do you remember?",
            reflection_text: "A saved reflection remains visible.",
            created_at: "2026-03-12T12:00:00.000Z",
            updated_at: null,
            content_item: {
                id: "content-1",
                title: "Can't Hurt Me",
                author: "David Goggins",
                cover_image_url: null,
            },
        }];

        // The query's cached page remains populated here even though the
        // selected type disables its request. This is the state reached after
        // changing from a loaded highlights view to Reflections.
        setQuerySnapshot("type=reflection");
        render(<BrainClientPage initialPage={initialPage} />);

        expect(screen.getByText("A saved reflection remains visible.")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /note from introduction/i })).not.toBeInTheDocument();
    });

    it("loads more notes when another page is available", async () => {
        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.click(screen.getByRole("button", { name: /load more notes/i }));

        await waitFor(() => {
            expect(fetchNextPageMock).toHaveBeenCalled();
        });
    });

    it("opens the notes AI panel with the current filtered scope", async () => {
        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.click(screen.getByRole("button", { name: /ask these notes/i }));

        expect((await screen.findAllByTestId("notes-ask-panel")).length).toBeGreaterThan(0);
        expect(
            screen
                .getAllByRole("button", { name: /close notes ai/i })
                .find((button) => button.getAttribute("aria-pressed") === "true")
        ).toBeTruthy();
        expect(notesAskPanelMock).toHaveBeenCalledWith(
            expect.objectContaining({
                currentScope: expect.objectContaining({
                    scope: { version: 1, itemType: "all" },
                    summary: "All content",
                }),
                onClose: expect.any(Function),
            })
        );
    });

    it("starts with the notes AI panel open when initialAskOpen is true", async () => {
        render(<BrainClientPage initialPage={initialPage} initialAskOpen />);

        expect((await screen.findAllByTestId("notes-ask-panel")).length).toBeGreaterThan(0);
        expect(
            screen
                .getAllByRole("button", { name: /close notes ai/i })
                .find((button) => button.getAttribute("aria-pressed") === "true")
        ).toBeTruthy();
    });

    it("does not re-add the ask query when navigation changes from ask-open notes to plain notes", async () => {
        setQuerySnapshot("ask=1");
        const { rerender } = render(<BrainClientPage initialPage={initialPage} initialAskOpen />);

        expect((await screen.findAllByTestId("notes-ask-panel")).length).toBeGreaterThan(0);
        routerReplaceMock.mockClear();

        setQuerySnapshot("");
        rerender(<BrainClientPage initialPage={initialPage} initialAskOpen />);

        await waitFor(() => {
            expect(screen.queryByTestId("notes-ask-panel")).not.toBeInTheDocument();
        });
        expect(new URL(window.location.href).searchParams.has("ask")).toBe(false);
    });

    it("routes mobile ask entry to the full-screen notes ask page", () => {
        mediaQueryState.value = {
            isNotesAskSidebarAvailable: false,
        };

        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.click(screen.getAllByRole("button", { name: /ask/i })[0]);

        expect(routerPushMock).toHaveBeenCalledWith(
            expect.stringContaining("/ask?scope=notes")
        );
        expect(routerPushMock).toHaveBeenCalledWith(
            expect.stringContaining("returnTo=%2Fnotes")
        );
    });

    it.each(["", "latest wording"])("captures the live search before the URL debounce when opening Ask: %s", (query) => {
        setQuerySnapshot("q=older+search");
        mediaQueryState.value.isNotesAskSidebarAvailable = false;
        window.history.replaceState({ preserved: true }, "", "/notes?q=older+search");
        render(<BrainClientPage initialPage={initialPage} />);

        if (query) {
            fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: query } });
        } else {
            fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
        }
        fireEvent.click(screen.getAllByRole("button", { name: /ask/i })[0]);

        const destination = new URL(routerPushMock.mock.calls[0][0], window.location.origin);
        const returnTo = new URL(destination.searchParams.get("returnTo")!, window.location.origin);
        expect(returnTo.searchParams.get("q")).toBe(query || null);
        expect(new URL(window.location.href).searchParams.get("q")).toBe(query || null);
        expect(window.history.state).toEqual({ preserved: true });
    });

    it("captures rapid query, source, type, color and sort changes for both return paths", () => {
        setQuerySnapshot("q=old&type=highlight&color=red&sort=oldest&unrelated=keep");
        mediaQueryState.value.isNotesAskSidebarAvailable = false;
        render(<BrainClientPage initialPage={initialPage} />);
        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: "intermediate" } });
        fireEvent.change(screen.getAllByDisplayValue("All content")[0], { target: { value: "content-1" } });
        fireEvent.click(screen.getAllByRole("button", { name: "Notes" })[0]);
        fireEvent.change(screen.getAllByLabelText("Filter highlights by color")[0], { target: { value: "blue" } });
        fireEvent.change(screen.getAllByDisplayValue("Oldest first")[0], { target: { value: "newest" } });
        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: "latest" } });
        fireEvent.click(screen.getAllByRole("button", { name: /ask/i })[0]);

        const destination = new URL(routerPushMock.mock.calls[0][0], window.location.origin);
        const returned = new URL(destination.searchParams.get("returnTo")!, window.location.origin);
        expect(Object.fromEntries(returned.searchParams)).toEqual({
            q: "latest", item: "content-1", type: "note", color: "blue", unrelated: "keep",
        });
        expect(window.location.pathname + window.location.search).toBe(returned.pathname + returned.search);
    });

    it("passes live desktop filters and a history snapshot callback without changing the chat scope", () => {
        setQuerySnapshot("q=older&ask=1");
        render(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: "latest" } });
        const panel = notesAskPanelMock.mock.calls.at(-1)![0];
        expect(panel.returnTo).toBe("/notes?q=latest&ask=1");
        expect(panel.currentScope.scope.filterQuery).toBe("latest");
        panel.onBeforeFullScreenNavigation();
        expect(window.location.pathname + window.location.search).toBe(panel.returnTo);
        expect(routerPushMock).not.toHaveBeenCalled();
    });

    it("registers the draft context without restoring a delayed search and retains it when reopening", () => {
        setQuerySnapshot("q=older&ask=1");
        render(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: "latest" } });
        const panel = notesAskPanelMock.mock.calls.at(-1)![0];
        act(() => panel.onContextReady("context-test-0123456789"));
        expect(window.location.pathname + window.location.search).toBe("/notes?q=latest&ask=1&notesContext=context-test-0123456789");
        fireEvent.click(screen.getByRole("button", { name: "Close notes AI" }));
        fireEvent.click(screen.getByRole("button", { name: "Ask these notes" }));
        expect(notesAskPanelMock.mock.calls.at(-1)![0].contextId).toBe("context-test-0123456789");
    });
    it("passes the same context through responsive Ask and its explicit return link", () => {
        setQuerySnapshot("q=older&notesContext=context-test-0123456789");
        mediaQueryState.value.isNotesAskSidebarAvailable = false;
        render(<BrainClientPage initialPage={initialPage} />);
        fireEvent.change(screen.getAllByPlaceholderText(/search notes/i)[0], { target: { value: "" } });
        fireEvent.click(screen.getAllByRole("button", { name: /ask/i })[0]);
        const destination = new URL(routerPushMock.mock.calls[0][0], window.location.origin);
        expect(destination.searchParams.get("notesContext")).toBe("context-test-0123456789");
        const returned = new URL(destination.searchParams.get("returnTo")!, window.location.origin);
        expect(returned.searchParams.get("notesContext")).toBe("context-test-0123456789");
        expect(returned.searchParams.has("q")).toBe(false);
    });

    it("opens the desktop notes ask sidebar without routing away", async () => {
        mediaQueryState.value = {
            isNotesAskSidebarAvailable: true,
        };

        render(<BrainClientPage initialPage={initialPage} />);

        fireEvent.click(screen.getByRole("button", { name: /ask these notes/i }));

        expect(routerPushMock).not.toHaveBeenCalled();
        expect((await screen.findAllByTestId("notes-ask-panel")).length).toBeGreaterThan(0);
    });

    it("keeps a fresh panel mounted while its context registers before the opening URL snapshot arrives", async () => {
        panelLifecycle.registerOnMount = true;
        const { rerender } = render(<BrainClientPage initialPage={initialPage} />);
        fireEvent.click(screen.getByRole("button", { name: "Ask these notes" }));
        await screen.findByTestId("notes-ask-panel");
        expect(Object.fromEntries(new URL(window.location.href).searchParams)).toEqual({
            ask: "1", notesContext: panelLifecycle.context,
        });
        expect(panelLifecycle.mounts).toBe(1);
        expect(panelLifecycle.unmounts).toBe(0);
        // Let useSearchParams catch up only after the child has registered.
        setQuerySnapshot(window.location.search.slice(1));
        rerender(<BrainClientPage initialPage={initialPage} />);
        expect(screen.getByTestId("notes-ask-panel")).toBeInTheDocument();
        expect(panelLifecycle.mounts).toBe(1);
    });

    it("keeps Close effective before the opening snapshot settles and reopens the same context", async () => {
        panelLifecycle.registerOnMount = true;
        const { rerender } = render(<BrainClientPage initialPage={initialPage} />);
        fireEvent.click(screen.getByRole("button", { name: "Ask these notes" }));
        await screen.findByTestId("notes-ask-panel");
        fireEvent.click(screen.getByRole("button", { name: "Close notes AI" }));
        expect(screen.queryByTestId("notes-ask-panel")).not.toBeInTheDocument();
        expect(new URL(window.location.href).searchParams.has("ask")).toBe(false);
        expect(new URL(window.location.href).searchParams.get("notesContext")).toBe(panelLifecycle.context);
        setQuerySnapshot(window.location.search.slice(1));
        rerender(<BrainClientPage initialPage={initialPage} />);
        expect(screen.queryByTestId("notes-ask-panel")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Ask these notes" }));
        expect(notesAskPanelMock.mock.calls.at(-1)![0].contextId).toBe(panelLifecycle.context);
    });

    it("keeps saved AI replies out of the notes evidence sidebar", async () => {
        setQuerySnapshot("ask=1");
        render(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        await screen.findByTestId("notes-ask-panel");
        fireEvent.click(screen.getAllByRole("button", { name: "AI insights" })[0]);
        expect(screen.queryByTestId("notes-ask-panel")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Ask these notes" })).not.toBeInTheDocument();
        expect(screen.getByText("No AI insights found")).toBeVisible();
        expect(window.location.search).toBe("?type=insight");
    });

    it("accepts external filter/context navigation without restoring the previous open URL", async () => {
        setQuerySnapshot("ask=1&notesContext=first-context-0123456789");
        const { rerender } = render(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        await screen.findByTestId("notes-ask-panel");
        setQuerySnapshot("q=returned&type=reflection&notesContext=second-context-0123456789");
        rerender(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        await waitFor(() => expect(screen.queryByTestId("notes-ask-panel")).not.toBeInTheDocument());
        expect(screen.getAllByPlaceholderText(/Search notes/i)[0]).toHaveValue("returned");
        expect(window.location.search).toBe("?q=returned&type=reflection&notesContext=second-context-0123456789");
        setQuerySnapshot("ask=1&notesContext=first-context-0123456789");
        rerender(<BrainClientPage initialPage={initialPage} initialAskOpen />);
        await screen.findByTestId("notes-ask-panel");
        expect(notesAskPanelMock.mock.calls.at(-1)![0].contextId).toBe("first-context-0123456789");
        expect(window.location.search).toBe("?ask=1&notesContext=first-context-0123456789");
    });

    it("does not lock body scroll for the desktop ask sidebar", async () => {
        render(<BrainClientPage initialPage={initialPage} initialAskOpen />);

        expect((await screen.findAllByTestId("notes-ask-panel")).length).toBeGreaterThan(0);
        expect(document.body.style.overflow).toBe("");
    });
});

vi.mock("@/hooks/useAuthUser", () => ({ useAuthSessionIdentity: () => ({ user: { id: "user-1" }, sessionEpoch: 0 }) }));
