import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthorChat } from "@/components/reader/AuthorChat";
import { useChat } from "@ai-sdk/react";
import { vi } from "vitest";

vi.mock("@ai-sdk/react", () => ({
    useChat: vi.fn(),
}));

function mockInteractionMedia({ desktop, coarse = false }: { desktop: boolean; coarse?: boolean }) {
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: query === "(pointer: coarse)" ? coarse : desktop,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

describe("AuthorChat", () => {
    const mockOnClose = vi.fn();
    const scrollToMock = vi.fn();
    const windowScrollToMock = vi.fn();
    const defaultProps = {
        contentId: "123",
        authorName: "Test Author",
        contentTitle: "Test Source",
        onClose: mockOnClose,
    };

    beforeAll(() => {
        Object.defineProperty(HTMLElement.prototype, "scrollTo", {
            configurable: true,
            value: scrollToMock,
        });
        Object.defineProperty(window, "scrollTo", {
            configurable: true,
            value: windowScrollToMock,
        });
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mockInteractionMedia({ desktop: false });
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("labels a panel as a discussion in place of the byline persona", () => {
        render(<AuthorChat {...defaultProps} authorName="Nora with Kai and Amina" chatSpeaker={null} />);
        expect(screen.getByRole("dialog", { name: "Discuss this source" })).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Ask a question about this source" })).toBeInTheDocument();
    });

    it("labels the chat with its designated guest", () => {
        render(<AuthorChat {...defaultProps} authorName="Steven Bartlett with Dana White" chatSpeaker="Dana White" />);
        expect(screen.getByRole("dialog", { name: "Chat with Dana White persona" })).toBeInTheDocument();
    });

    it("labels individual replies when the verified speaker changes", () => {
        vi.mocked(useChat).mockReturnValue({
            messages: [
                { id: "first", role: "assistant", metadata: { authorChatSpeaker: "Kai Wells" }, parts: [{ type: "text", text: "A first reply" }] },
                { id: "second", role: "assistant", metadata: { authorChatSpeaker: "Amina Lake" }, parts: [{ type: "text", text: "A second reply" }] },
            ],
            sendMessage: vi.fn(), status: "ready", error: null,
        } as unknown as ReturnType<typeof useChat>);
        render(<AuthorChat {...defaultProps} chatSpeaker="Kai Wells" />);
        expect(screen.getByRole("dialog", { name: "Chat with Amina Lake persona" })).toBeInTheDocument();
        expect(screen.getByText("Kai Wells")).toBeInTheDocument();
        expect(screen.getAllByText("Amina Lake")).toHaveLength(2);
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
        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Keep my question")).toBeInTheDocument();
        expect(screen.queryByText("Unfinished claim")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Go deeper" })).not.toBeInTheDocument();
        for (const button of screen.getAllByRole("button", { name: "Export chat with QR code" })) expect(button).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => { expect(regenerate).toHaveBeenCalledWith(); });
        expect(setMessages).toHaveBeenCalledWith([expect.objectContaining({ id: "question" })]);
    });

    it("keeps mobile focus on the themed dialog until the composer is tapped", async () => {
        const { container } = render(<AuthorChat {...defaultProps} readerTheme="sepia" />);

        const dialog = screen.getByTestId("author-chat-dialog");
        const input = screen.getByRole("textbox", { name: /Ask Test Author a question/i });
        const closeButton = screen.getByRole("button", { name: /close chat/i });
        const sendButton = screen.getByRole("button", { name: /send message/i });

        await waitFor(() => expect(dialog).toHaveFocus());

        expect(input).not.toHaveFocus();
        expect(input).toHaveAttribute("placeholder", "Ask a question…");
        expect(dialog).toHaveClass("reader-sepia", "h-[100dvh]");
        expect(input).toHaveClass("text-base");
        expect(closeButton).toHaveClass("size-11");
        expect(sendButton).toHaveClass("size-11");
        expect(document.body).toHaveStyle({ overflow: "hidden" });
        expect(document.body).toHaveStyle({ position: "fixed" });
        expect(document.documentElement).toHaveStyle({ overflow: "hidden" });
        expect(container).toHaveAttribute("aria-hidden", "true");
        expect(container.inert).toBe(true);
        expect(container).toHaveStyle({ pointerEvents: "none" });
    });

    it("preserves immediate composer focus on reader-interaction desktop widths", async () => {
        mockInteractionMedia({ desktop: true });

        render(<AuthorChat {...defaultProps} />);

        const input = screen.getByRole("textbox", { name: /Ask Test Author a question/i });
        await waitFor(() => expect(input).toHaveFocus());
    });

    it("keeps touch-safe interaction sizing in landscape mobile widths", async () => {
        mockInteractionMedia({ desktop: true, coarse: true });

        render(<AuthorChat {...defaultProps} />);

        const dialog = screen.getByTestId("author-chat-dialog");
        const input = screen.getByRole("textbox", { name: /Ask Test Author a question/i });

        await waitFor(() => expect(dialog).toHaveFocus());
        expect(input).not.toHaveFocus();
        expect(input).toHaveClass("text-base");
        expect(screen.getByRole("button", { name: /close chat/i })).toHaveClass("size-11");
        expect(screen.getByRole("button", { name: /send message/i })).toHaveClass("size-11");
    });

    it("tracks the visible viewport while the software keyboard changes its geometry", async () => {
        vi.stubGlobal("innerHeight", 800);
        vi.stubGlobal("visualViewport", {
            height: 504,
            offsetTop: 12,
            scale: 1,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        });

        render(<AuthorChat {...defaultProps} />);

        await waitFor(() => {
            expect(screen.getByTestId("author-chat-dialog")).toHaveStyle({
                height: "504px",
                top: "12px",
            });
        });
    });

    it("renders the empty state with author details and starter prompts", () => {
        render(<AuthorChat {...defaultProps} />);

        expect(screen.getByText("Test Author")).toBeInTheDocument();
        expect(screen.getAllByText("Test Source").length).toBeGreaterThan(0);
        expect(screen.getByText("Explore the ideas")).toBeInTheDocument();
        expect(screen.getByText("Test the book's arguments, challenge a point, or explore what matters most.")).toBeInTheDocument();
        expect(screen.getByText("Try asking")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "What's the core argument?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "What would a skeptic say?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "How can I apply this in real life?" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Which idea matters most?" })).toBeInTheDocument();
        expect(document.querySelector(".lucide-sparkles")).not.toBeInTheDocument();
    });

    it("uses reading-progress-aware empty-state guidance", () => {
        render(<AuthorChat {...defaultProps} hasCompletedReading={false} />);

        expect(screen.getByText("Clarify an idea, challenge an argument, or go deeper as you read.")).toBeInTheDocument();
    });

    it("calls onClose when close button is clicked", () => {
        render(<AuthorChat {...defaultProps} />);
        const closeButton = screen.getByRole("button", { name: /close chat/i });
        fireEvent.click(closeButton);
        expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it("can submit a message", async () => {
        const mockSendMessage = vi.fn();
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        const input = screen.getByRole("textbox", { name: /Ask Test Author a question/i });
        fireEvent.change(input, { target: { value: "Hello there" } });

        const form = input.closest("form");
        expect(form).toBeInTheDocument();

        fireEvent.submit(form!);

        expect(mockSendMessage).toHaveBeenCalledWith({ text: "Hello there" });
    });

    it("sends the selected starter prompt", () => {
        const mockSendMessage = vi.fn();
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        fireEvent.click(screen.getByRole("button", { name: "What would a skeptic say?" }));

        expect(mockSendMessage).toHaveBeenCalledWith({ text: "What would a skeptic say?" });
    });

    it("shows the transcript after chat starts instead of the intro panel", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "u1",
                    role: "user",
                    content: "Tell me the main idea",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        expect(screen.queryByText("Keep the conversation going")).not.toBeInTheDocument();
        expect(screen.getByText("Tell me the main idea")).toBeInTheDocument();
    });

    it("renders assistant message from content when parts are undefined", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m1",
                    role: "assistant",
                    content: "Message from content fallback",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Message from content fallback")).toBeInTheDocument();
    });

    it("prefers text assembled from parts over content", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m2",
                    role: "assistant",
                    content: "Should not be shown",
                    parts: [
                        { type: "text", text: "Message from " },
                        { type: "text", text: "parts" },
                    ],
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Message from parts")).toBeInTheDocument();
        expect(screen.queryByText("Should not be shown")).not.toBeInTheDocument();
    });

    it("falls back to content when parts exist but contain no text parts", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "m3",
                    role: "assistant",
                    content: "Fallback when parts has no text",
                    parts: [{ type: "tool-invocation", toolName: "search", args: {} }],
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Fallback when parts has no text")).toBeInTheDocument();
    });

    it("renders follow-up actions only for the latest assistant message", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a1",
                    role: "assistant",
                    content: "First assistant answer",
                },
                {
                    id: "u1",
                    role: "user",
                    content: "Tell me more",
                },
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest assistant answer",
                },
            ],
            sendMessage: vi.fn(),
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        expect(screen.getAllByRole("button", { name: "Go deeper" })).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: "Give me an example" })).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: "What's the counterargument?" })).toHaveLength(1);
    });

    it("sends the canned follow-up prompt for the selected action", () => {
        const mockSendMessage = vi.fn();
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest assistant answer",
                },
            ],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        fireEvent.click(screen.getByRole("button", { name: "Give me an example" }));

        expect(mockSendMessage).toHaveBeenCalledWith({
            text: "Give me a concrete real-world example of your last point.",
        });
    });

    it("hides follow-up actions while a response is streaming", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest assistant answer",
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

        render(<AuthorChat {...defaultProps} />);

        expect(screen.queryByRole("button", { name: "Go deeper" })).not.toBeInTheDocument();
        expect(screen.getByText("Thinking...")).toBeInTheDocument();
    });

    it("keeps user entrance motion without masking a streaming assistant response", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "u1",
                    role: "user",
                    content: "Explain the core idea",
                },
                {
                    id: "a1",
                    role: "assistant",
                    content: "The response is still arriving",
                },
            ],
            sendMessage: vi.fn(),
            status: "streaming",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        expect(screen.getByText("Explain the core idea").closest(".justify-end")).toHaveClass("animate-in");
        expect(screen.getByText("The response is still arriving").closest(".justify-start")).not.toHaveClass("animate-in");
    });

    it("displays error state when error occurs", () => {
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error("Failed to chat"),
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
    });

    it("renders structured API error messages", () => {
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error(JSON.stringify({
                error: {
                    code: "INTERNAL_ERROR",
                    message: "AI service is not configured.",
                },
            })),
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("AI service is not configured.")).toBeInTheDocument();
    });

    it("renders rate limit message from structured API errors", () => {
        (useChat as any).mockReturnValue({
            messages: [],
            sendMessage: vi.fn(),
            status: "error",
            error: new Error(JSON.stringify({
                error: {
                    code: "RATE_LIMITED",
                    message: "Too many requests. Please wait 20 seconds and try again.",
                },
            })),
        });

        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Too many requests. Please wait 20 seconds and try again.")).toBeInTheDocument();
    });
});
