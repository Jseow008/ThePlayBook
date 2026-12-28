import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AskClientPage } from "@/app/(public)/ask/client-page";
import { useChat } from "@ai-sdk/react";
import { clearLibraryChatSessions } from "@/lib/library-chat-session";
import { vi } from "vitest";
import type { LibrarySnapshot } from "@/lib/server/library-snapshot";
import { createNotesChatScope, serializeNotesChatScope } from "@/lib/notes-chat-scope";

vi.mock("@/hooks/useVerifiedChatSession", () => ({
    useVerifiedChatSession: () => ({ ownerKey: "account-a:session-a", isCurrent: () => true }),
}));

const {
    scrollIntoViewMock,
    scrollToMock,
    infiniteHighlightsState,
} = vi.hoisted(() => ({
    scrollIntoViewMock: vi.fn(),
    scrollToMock: vi.fn(),
    infiniteHighlightsState: {
        value: {
            data: undefined,
            isLoading: false,
            isError: false,
        } as {
            data:
                | {
                    pages: Array<{
                        data: Array<Record<string, unknown>>;
                        nextCursor: string | null;
                    }>;
                    pageParams: Array<string | null>;
                }
                | undefined;
            isLoading: boolean;
            isError: boolean;
        },
    },
}));

const scopeQuery = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(scopeQuery.value) }));

vi.mock("@ai-sdk/react", () => ({
    useChat: vi.fn(),
}));

vi.mock("@/hooks/useHighlights", () => ({
    useInfiniteHighlights: () => infiniteHighlightsState.value,
}));

const notesAskPanelMock = vi.fn();

vi.mock("@/components/notes/NotesAskPanel", () => ({
    NotesAskPanel: (props: any) => {
        notesAskPanelMock(props);
        return <div data-testid="notes-page-panel">Notes page panel</div>;
    },
}));

vi.mock("next/link", () => ({
    default: (props: React.ComponentPropsWithoutRef<"a">) => <a {...props} />,
}));

describe("AskClientPage", () => {
    const defaultSnapshot: LibrarySnapshot = {
        totalItems: 53,
        completedCount: 16,
        inProgressCount: 37,
        savedButNotStartedCount: 0,
        authorNames: ["David Goggins"],
    };

    beforeAll(() => {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
            configurable: true,
            value: scrollIntoViewMock,
        });
        Object.defineProperty(HTMLElement.prototype, "scrollTo", {
            configurable: true,
            value: scrollToMock,
        });
    });

    beforeEach(() => {
        vi.clearAllMocks();
        clearLibraryChatSessions();
        scopeQuery.value = "";
        notesAskPanelMock.mockClear();
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: false,
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn(),
            })),
        });
        infiniteHighlightsState.value = {
            data: undefined,
            isLoading: false,
            isError: false,
        };
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });
    });

    it("keeps the failed question retryable without presenting its partial answer as complete", async () => {
        const regenerate = vi.fn();
        const setMessages = vi.fn();
        vi.mocked(useChat).mockReturnValue({
            messages: [
                { id: "question", role: "user", parts: [{ type: "text", text: "Keep my question" }] },
                { id: "partial", role: "assistant", parts: [{ type: "text", text: "Unfinished claim" }] },
            ],
            sendMessage: vi.fn(), setMessages, regenerate, status: "error", error: new Error("Disconnected"),
        } as unknown as ReturnType<typeof useChat>);
        render(<AskClientPage />);
        expect(screen.getByText("Keep my question")).toBeInTheDocument();
        expect(screen.queryByText("Unfinished claim")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Which source says this?" })).not.toBeInTheDocument();
        for (const button of screen.getAllByRole("button", { name: "Export chat with QR code" })) expect(button).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => { expect(regenerate).toHaveBeenCalledWith(); });
        expect(setMessages).toHaveBeenCalledWith([expect.objectContaining({ id: "question" })]);
    });

    it("renders the empty state and starter prompts", () => {
        render(<AskClientPage initialLibrarySnapshot={defaultSnapshot} />);
        const activeTab = screen.getByRole("link", { name: "Library" });
        expect(activeTab).toHaveAttribute("aria-current", "page");
        expect(activeTab).toHaveClass("app-choice", "app-choice-inset");
        expect(screen.getByRole("link", { name: "Current Notes" })).not.toHaveClass("app-choice");

        expect(screen.getByRole("heading", { name: "Ask My Library" })).toBeInTheDocument();
        expect(screen.getByText("Library scope")).toBeInTheDocument();
        expect(screen.getByText("Ask across your reading life")).toBeInTheDocument();
        expect(screen.getAllByText("53 in library")).toHaveLength(2);
        expect(screen.getByText("0 saved but not started")).toBeInTheDocument();
        expect(screen.getByText("Enter to send · Shift+Enter for newline")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("Ask about the ideas in your library...")).toBeInTheDocument();
        expect(screen.queryByText("Library Assistant · AI Search")).not.toBeInTheDocument();
        expect(screen.getByText("Good places to start")).toBeInTheDocument();
        expect(scrollIntoViewMock).not.toHaveBeenCalled();
        expect(scrollToMock).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "What have I completed in my library?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Which authors show up most in my saved items?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Which saved item is most relevant to discipline, and why?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "What themes show up across my saved items?" })).toBeInTheDocument();
    });

    it("uses the default back link when no return context is provided", () => {
        render(<AskClientPage initialLibrarySnapshot={defaultSnapshot} />);

        expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    });

    it("uses the notes back link when return context is provided", () => {
        render(<AskClientPage returnTo="/notes?ask=1" />);

        expect(screen.getByRole("link", { name: "Back to notes" })).toHaveAttribute("href", "/notes?ask=1");
    });

    it("renders the mobile Ask subnav and notes-scoped page when scope=notes", () => {
        infiniteHighlightsState.value = {
            data: {
                pages: [
                    {
                        data: [
                            {
                                id: "highlight-1",
                                user_id: "user-1",
                                content_item_id: "content-1",
                                segment_id: "seg-1",
                                highlighted_text: "A saved note",
                                note_body: "note",
                                color: "blue",
                                anchor_start: 0,
                                anchor_end: 10,
                                created_at: "2026-03-11T12:00:00.000Z",
                                updated_at: null,
                                content_item: null,
                                segment: null,
                            },
                        ],
                        nextCursor: null,
                    },
                ],
                pageParams: [null],
            },
            isLoading: false,
            isError: false,
        };

        render(<AskClientPage scope="notes" />);
        const activeTab = screen.getByRole("link", { name: "Current Notes" });
        expect(activeTab).toHaveAttribute("aria-current", "page");
        expect(activeTab).toHaveClass("app-choice", "app-choice-inset");
        expect(screen.getByRole("link", { name: "Library" })).not.toHaveClass("app-choice");

        const libraryHref = screen.getByRole("link", { name: "Library" }).getAttribute("href") ?? "";
        const notesHref = screen.getByRole("link", { name: "Current Notes" }).getAttribute("href") ?? "";
        const libraryUrl = new URL(libraryHref, "http://localhost");
        const notesUrl = new URL(notesHref, "http://localhost");

        expect(libraryUrl.pathname).toBe("/ask");
        expect(libraryUrl.searchParams.get("scope")).toBeNull();
        expect(libraryUrl.searchParams.get("notesScope")).toBeTruthy();
        expect(notesUrl.pathname).toBe("/ask");
        expect(notesUrl.searchParams.get("scope")).toBe("notes");
        expect(notesUrl.searchParams.get("notesScope")).toBeTruthy();
        expect(screen.getByTestId("notes-page-panel")).toBeInTheDocument();
        expect(notesAskPanelMock).toHaveBeenCalledWith(
            expect.objectContaining({
                currentScope: expect.objectContaining({
                    scope: { version: 1, itemType: "all" },
                    summary: "All saved highlights, notes, and reflections",
                }),
                variant: "page",
            })
        );
    });

    it("keeps default scope complete regardless of the loaded page", () => {
        const initialNotesPage = {
            data: Array.from({ length: 30 }, (_, index) => ({
                id: `highlight-${index + 1}`,
                user_id: "user-1",
                content_item_id: "content-1",
                segment_id: "seg-1",
                highlighted_text: `Saved note ${index + 1}`,
                note_body: "note",
                color: "blue",
                anchor_start: 0,
                anchor_end: 10,
                created_at: `2026-03-11T12:${String(index).padStart(2, "0")}:00.000Z`,
                updated_at: null,
                content_item: null,
                segment: null,
            })),
            nextCursor: "2026-03-11T12:00:00.000Z",
        };

        render(<AskClientPage scope="notes" initialNotesPage={initialNotesPage as any} />);

        expect(notesAskPanelMock).toHaveBeenCalledWith(
            expect.objectContaining({
                currentScope: expect.objectContaining({
                    scope: { version: 1, itemType: "all" },
                    summary: "All saved highlights, notes, and reflections",
                }),
                variant: "page",
            })
        );
    });

    it("honors notes scope on desktop instead of forcing library scope", () => {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            value: vi.fn().mockImplementation((query: string) => ({
                matches: true,
                media: query,
                onchange: null,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn(),
            })),
        });

        infiniteHighlightsState.value = {
            data: {
                pages: [{ data: [], nextCursor: null }],
                pageParams: [null],
            },
            isLoading: false,
            isError: false,
        };

        render(<AskClientPage scope="notes" />);

        expect(screen.getByRole("heading", { name: "Ask These Notes" })).toBeInTheDocument();
        expect(screen.getAllByRole("heading", { name: "Ask These Notes" })).toHaveLength(1);
        expect(screen.getByTestId("notes-page-panel")).toBeInTheDocument();
    });

    it("passes a provided notes scope through to the full-screen notes panel", () => {
        const initialNotesScope = createNotesChatScope({ version: 1, itemType: "reflection", filterQuery: "discipline" }, 'search: "discipline"');

        render(
            <AskClientPage
                scope="notes"
                initialNotesScope={initialNotesScope}
            />
        );

        expect(notesAskPanelMock).toHaveBeenCalledWith(
            expect.objectContaining({
                currentScope: expect.objectContaining({
                    scope: initialNotesScope.scope,
                    summary: 'search: "discipline"',
                    signature: initialNotesScope.signature,
                }),
                variant: "page",
            })
        );

        const expectedSerializedScope = serializeNotesChatScope(initialNotesScope);
        const libraryHref = screen.getByRole("link", { name: "Library" }).getAttribute("href") ?? "";
        const notesHref = screen.getByRole("link", { name: "Current Notes" }).getAttribute("href") ?? "";
        const libraryUrl = new URL(libraryHref, "http://localhost");
        const notesUrl = new URL(notesHref, "http://localhost");

        expect(libraryUrl.searchParams.get("scope")).toBeNull();
        expect(libraryUrl.searchParams.get("notesScope")).toBe(expectedSerializedScope);
        expect(notesUrl.searchParams.get("scope")).toBe("notes");
        expect(notesUrl.searchParams.get("notesScope")).toBe(expectedSerializedScope);
    });

    it("sends the selected starter prompt", () => {
        const mockSendMessage = vi.fn();
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AskClientPage initialLibrarySnapshot={defaultSnapshot} />);

        fireEvent.click(screen.getByRole("button", { name: "What have I completed in my library?" }));

        expect(mockSendMessage).toHaveBeenCalledWith(expect.objectContaining({ role: "user", parts: [{ type: "text", text: "What have I completed in my library?" }] }));
    });

    it("shows the transcript after chat starts instead of the intro panel", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "u1",
                    role: "user",
                    content: "Find patterns in my reading",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AskClientPage initialLibrarySnapshot={defaultSnapshot} />);

        expect(screen.queryByText("Search the ideas you've saved")).not.toBeInTheDocument();
        expect(screen.getByText("Find patterns in my reading")).toBeInTheDocument();
    });

    it("renders assistant message from content when parts are undefined", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m1",
                    role: "assistant",
                    content: "Ask page content fallback",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AskClientPage initialLibrarySnapshot={defaultSnapshot} />);
        expect(screen.getByText("Ask page content fallback")).toBeInTheDocument();
    });

    it("prefers text assembled from parts over content", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m2",
                    role: "assistant",
                    content: "Should not be shown",
                    parts: [
                        { type: "text", text: "Ask page " },
                        { type: "text", text: "parts text" },
                    ],
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AskClientPage />);
        expect(screen.getByText("Ask page parts text")).toBeInTheDocument();
        expect(screen.queryByText("Should not be shown")).not.toBeInTheDocument();
    });

    it("falls back to content when parts exist but contain no text parts", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m3",
                    role: "assistant",
                    content: "Fallback for non-text parts",
                    parts: [{ type: "tool-invocation", toolName: "search", args: {} }],
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AskClientPage />);
        expect(screen.getByText("Fallback for non-text parts")).toBeInTheDocument();
    });

    it("does not render an empty assistant bubble or follow-up actions", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "u1",
                    role: "user",
                    content: "Summarize my library",
                },
                {
                    id: "a1",
                    role: "assistant",
                    parts: [],
                },
            ],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error("Something went wrong. Please try asking again."),
        });

        const { container } = render(<AskClientPage />);

        expect(screen.getByText("Summarize my library")).toBeInTheDocument();
        expect(screen.getByText("Something went wrong. Please try asking again.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Which source says this?" })).not.toBeInTheDocument();
        expect(container.querySelectorAll(".prose")).toHaveLength(1);
    });

    it("renders follow-up actions only for the latest assistant message", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a1",
                    role: "assistant",
                    content: "First answer",
                },
                {
                    id: "u1",
                    role: "user",
                    content: "Tell me more",
                },
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest answer",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AskClientPage />);

        expect(screen.getAllByRole("button", { name: "Which source says this?" })).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: "Summarize the overlap" })).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: "Show me another perspective" })).toHaveLength(1);
    });

    it("sends the canned follow-up prompt for the selected action", () => {
        const mockSendMessage = vi.fn();
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest answer",
                },
            ],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AskClientPage />);

        fireEvent.click(screen.getByRole("button", { name: "Summarize the overlap" }));

        expect(mockSendMessage).toHaveBeenCalledWith(expect.objectContaining({ role: "user", parts: [{ type: "text", text: "Summarize the shared idea across the sources behind your last answer." }] }));
    });

    it("hides follow-up actions while a response is streaming", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest answer",
                },
                {
                    id: "u2",
                    role: "user",
                    content: "Keep going",
                },
            ],
            sendMessage: vi.fn(),
            status: "streaming",
            error: null,
        });

        render(<AskClientPage />);

        expect(screen.queryByRole("button", { name: "Which source says this?" })).not.toBeInTheDocument();
        expect(screen.getByText("Reading your library...")).toBeInTheDocument();
    });

    it("renders structured API error messages", () => {
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error(JSON.stringify({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "AI service is not configured. Please contact an administrator.",
                },
            })),
        });

        render(<AskClientPage />);
        expect(screen.getByText("AI service is not configured. Please contact an administrator.")).toBeInTheDocument();
    });

    it("renders rate limit message from structured API errors", () => {
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error(JSON.stringify({
                error: {
                    code: "RATE_LIMITED",
                    message: "Too many requests. Please wait a moment.",
                },
            })),
        });

        render(<AskClientPage />);
        expect(screen.getByText("Too many requests. Please wait a moment.")).toBeInTheDocument();
    });

it('preserves the Notes comparison snapshot through existing Library/Current Notes navigation without replacing active scope', () => {
    const active = createNotesChatScope({ version: 1, itemType: 'all', filterQuery: 'alpha' });
    const filters = createNotesChatScope({ version: 1, itemType: 'note', filterQuery: 'beta' });
    scopeQuery.value = new URLSearchParams({ notesFilters: serializeNotesChatScope(filters) }).toString();
    render(<AskClientPage scope="notes" initialNotesScope={active} returnTo="/notes?q=beta" />);
    for (const name of ['Library', 'Current Notes']) {
        const href = new URL(screen.getByRole('link', { name }).getAttribute('href')!, window.location.origin);
        expect(href.searchParams.get('notesScope')).toBe(serializeNotesChatScope(active));
        expect(href.searchParams.get('notesFilters')).toBe(serializeNotesChatScope(filters));
        expect(href.searchParams.get('returnTo')).toBe('/notes?q=beta');
    }
});

    it("announces response state without exposing streamed text or stealing focus", () => {
        const update = (status: string, text = "", error: Error | null = null) => {
            vi.mocked(useChat).mockReturnValue({
                messages: [{ id: "q", role: "user", parts: [{ type: "text", text: "Question" }] },
                    ...(text ? [{ id: "a", role: "assistant", parts: [{ type: "text", text }] }] : [])],
                sendMessage: vi.fn(), status, error,
            } as unknown as ReturnType<typeof useChat>);
        };
        update("submitted");
        const view = render(<AskClientPage/>);
        const live = screen.getByRole("status", { name: "Library response status" });
        expect(live).toHaveAttribute("aria-live", "polite");
        expect(live).toHaveAttribute("aria-atomic", "true");
        expect(live).not.toBeEmptyDOMElement();
        const composer = screen.getByRole("textbox");
        composer.focus();
        update("streaming", "Partial answer");
        view.rerender(<AskClientPage/>);
        expect(live).toHaveTextContent("Receiving your response");
        expect(live).not.toHaveTextContent("Partial answer");
        update("ready", "Final answer");
        view.rerender(<AskClientPage/>);
        expect(live).toHaveTextContent("Response ready.");
        expect(composer).toHaveFocus();
        update("error", "", new Error("Unavailable"));
        view.rerender(<AskClientPage/>);
        expect(live).toHaveTextContent("Request failed.");
        expect(live).not.toHaveTextContent("Response ready.");
        expect(composer).toHaveFocus();
        expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    });
});
