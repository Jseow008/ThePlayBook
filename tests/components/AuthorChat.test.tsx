import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthorChat } from "@/components/reader/AuthorChat";
import { useVerifiedChatSession } from "@/hooks/useVerifiedChatSession";
import { useChat } from "@ai-sdk/react";
import { vi } from "vitest";

vi.mock("@/hooks/useVerifiedChatSession", () => ({
    useVerifiedChatSession: vi.fn(),
}));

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
        sessionStorage.clear();
        vi.mocked(useVerifiedChatSession).mockReturnValue({
            ownerKey: null, verificationState: "signed-out", resolved: true,
            isCurrent: () => false, retryVerification: vi.fn(),
        });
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

    it("recovers a draft only for the same passage and revision, and clears it on New chat", () => {
        const passage = { segmentId: "123", anchorStart: 0, anchorEnd: 6, text: "Focus." };
        const chat = (start: number, revision: number) => <AuthorChat {...defaultProps}
            contentRevision={String(revision)} passage={{ ...passage, anchorStart: start, anchorEnd: start + 6 }}/>;
        const view = render(chat(0, 1));
        const input = () => screen.getByRole("textbox", { name: "Ask about this passage" });
        fireEvent.change(input(), { target: { value: "How do I apply this?" } });
        view.rerender(chat(12, 1));
        expect(input()).toHaveValue("");
        view.rerender(chat(0, 2));
        expect(input()).toHaveValue("");
        view.unmount();
        render(chat(0, 1));
        expect(input()).toHaveValue("How do I apply this?");
        vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
        expect(screen.getByRole("button", { name: "New chat" })).toHaveClass("touch-target-44");
        fireEvent.click(screen.getByRole("button", { name: "New chat" }));
        expect(input()).toHaveValue("How do I apply this?");
        fireEvent.click(screen.getByRole("button", { name: "New chat" }));
        expect(input()).toHaveValue("");
    });

    it("fits a recovered multiline question on mount and after rotation", () => {
        const chat = <AuthorChat {...defaultProps} contentRevision="1" />;
        const view = render(chat);
        const draft = "What if I only have 20 minutes?\nWhere should I start?";
        fireEvent.change(screen.getByRole("textbox"), { target: { value: draft } });
        view.unmount();

        const height = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockReturnValue(76);
        try {
            render(chat);
            const input = screen.getByRole("textbox");
            expect(input).toHaveValue(draft);
            expect(input).toHaveStyle({ height: "76px" });
            height.mockReturnValue(210);
            fireEvent.resize(window);
            expect(input).toHaveStyle({ height: "160px" });
            height.mockReturnValue(100);
            fireEvent.resize(window);
            expect(input).toHaveStyle({ height: "100px" });
        } finally {
            height.mockRestore();
        }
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

    it("compacts the full Author composer when a keyboard leaves a short viewport", async () => {
        vi.stubGlobal("innerHeight", 390);
        vi.stubGlobal("visualViewport", {
            height: 230, offsetTop: 0, scale: 1,
            addEventListener: vi.fn(), removeEventListener: vi.fn(),
        });
        render(<AuthorChat {...defaultProps} />);
        await waitFor(() => expect(screen.getByTestId("author-chat-dialog"))
            .toHaveClass("reader-compact-chat", "reader-short-chat"));
    });

    it("allows a saved reply preview to grow past the starter panel until dismissed", async () => {
        const ownerKey = JSON.stringify(["account", "session"]);
        vi.mocked(useVerifiedChatSession).mockReturnValue({
            ownerKey, verificationState: "verified", resolved: true,
            isCurrent: key => key === ownerKey, retryVerification: vi.fn(),
        });
        vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [], count: 0 })));
        const passage = { segmentId: "seg", text: "Rest helps.", anchorStart: 0, anchorEnd: 11 };
        render(<AuthorChat {...defaultProps} passage={passage} initialInsight={{
            id: "saved", version: 1, question: "Why?", answer: "Try taking a break.",
            source: { kind: "passage", contentId: "123", title: "Test Source", author: "Test Author", passage },
            reply_key: '["q","a"]', citations: [], personal_note: "Private", created_at: "2026-12-20T14:00:00Z",
        }} />);
        const panel = screen.getByRole("dialog");
        expect(panel).toHaveClass("h-auto", "max-h-[var(--passage-viewport)]");
        expect(await screen.findByRole("button", { name: "Continue with this reply" })).toBeVisible();
        expect(screen.queryByText("Private")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Ask a new question" }));
        expect(panel).toHaveClass("max-h-[min(34rem,var(--passage-viewport))]");
    });

    it("fits the opening passage panel to its contents and expands for a conversation", () => {
        const passage = { segmentId: "seg", text: "Rest helps.", anchorStart: 0, anchorEnd: 11 };
        const { rerender } = render(<AuthorChat {...defaultProps} passage={passage} />);
        const dialog = screen.getByRole("dialog", { name: "Ask AI about this passage" });
        expect(dialog).toHaveClass("h-auto", "max-h-[min(34rem,var(--passage-viewport))]", "transition-opacity");
        expect(dialog.style.getPropertyValue("--passage-viewport")).toBe("100dvh");
        expect(screen.getByRole("main")).toHaveClass("overflow-y-auto", "flex-initial");

        vi.mocked(useChat).mockReturnValue({
            messages: [{ id: "q", role: "user", parts: [{ type: "text", text: "How does it help?" }] }],
            sendMessage: vi.fn(), status: "ready",
        } as unknown as ReturnType<typeof useChat>);
        rerender(<AuthorChat {...defaultProps} passage={passage} />);
        expect(screen.getByText("How does it help?")).toBeVisible();
        expect(dialog).toHaveClass("h-[46rem]", "max-h-[var(--passage-viewport)]");
        expect(screen.getByRole("main")).toHaveClass("flex-1");
        expect(screen.queryByText("What would you like to know?")).not.toBeInTheDocument();
    });

    it("keeps a long passage above the keyboard and the question editable", async () => {
        vi.stubGlobal("innerHeight", 844);
        vi.stubGlobal("visualViewport", {
            height: 340, offsetTop: 20, scale: 1,
            addEventListener: vi.fn(), removeEventListener: vi.fn(),
        });
        const text = "A longer passage. ".repeat(24).trim();
        const passage = { segmentId: "seg", text, anchorStart: 0, anchorEnd: text.length };
        render(<AuthorChat {...defaultProps} passage={passage} />);
        const dialog = screen.getByRole("dialog");
        await waitFor(() => expect(dialog).toHaveStyle({ bottom: "484px" }));
        expect(dialog.style.getPropertyValue("--passage-viewport")).toBe("min(100dvh, 340px)");
        expect(screen.getByRole("blockquote")).toHaveClass("overflow-auto");
        expect(screen.getByRole("textbox")).toBeEnabled();
        expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    });

    it("retains the full question when a short landscape editor makes room for typing", async () => {
        vi.stubGlobal("visualViewport", {
            height: 200, offsetTop: 0, scale: 1,
            addEventListener: vi.fn(), removeEventListener: vi.fn(),
        });
        const passage = { segmentId: "seg", text: "Rest helps.", anchorStart: 0, anchorEnd: 11 };
        render(<AuthorChat {...defaultProps} passage={passage} />);
        fireEvent.click(await screen.findByRole("button", { name: "Apply this" }));
        const input = screen.getByRole("textbox");
        expect(input).toHaveValue("How could I apply this idea?");
        expect(screen.queryByRole("button", { name: "Apply this" })).not.toBeInTheDocument();
        expect(screen.getByRole("blockquote")).toHaveTextContent(passage.text);
        fireEvent.change(input, { target: { value: "" } });
        expect(screen.getByRole("button", { name: "Explain this" })).toBeVisible();
    });

    it.each([
        ["Explain this passage in simple terms.", "Explain this passage in simple terms.", false],
        ["Give me an example", "Give me a concrete real-world example of your last point.", true],
    ] as const)("requires consent before %s replaces an unfinished passage question", (label, prompt, followUp) => {
        const sendMessage = vi.fn();
        vi.mocked(useChat).mockReturnValue({
            messages: followUp ? [{ id: "a", role: "assistant", content: "Here is why." }] : [],
            sendMessage, status: "ready",
        } as unknown as ReturnType<typeof useChat>);
        const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
        vi.stubGlobal("confirm", confirm);
        const passage = { segmentId: "seg", text: "Rest helps.", anchorStart: 0, anchorEnd: 11 };
        render(<AuthorChat {...defaultProps} passage={passage} />);
        const field = screen.getByRole("textbox");
        const draft = "  But why?\nOne more thought  ";
        fireEvent.change(field, { target: { value: draft } });
        const suggestion = screen.getByRole("button", { name: label });
        fireEvent.click(suggestion);
        expect(field).toHaveValue(draft);
        fireEvent.click(suggestion);
        expect(field).toHaveValue(prompt);
        expect(confirm).toHaveBeenCalledTimes(2);
        expect(sendMessage).not.toHaveBeenCalled();
    });

    it("lets the same owner recheck the chat session without losing or sending a draft", () => {
        const ownerKey = "verified-owner";
        const retryVerification = vi.fn();
        const identity = { ownerKey, resolved: true, isCurrent: () => true, retryVerification };
        vi.mocked(useVerifiedChatSession).mockReturnValue({ ...identity, verificationState: "verified" });
        const view = render(<AuthorChat {...defaultProps}/>);
        const input = screen.getByRole("textbox");
        fireEvent.change(input, { target: { value: "Private thought" } });
        vi.mocked(useVerifiedChatSession).mockReturnValue({ ...identity, verificationState: "failed", isCurrent: () => false });
        view.rerender(<AuthorChat {...defaultProps}/>);
        expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Check again" }));
        expect(retryVerification).toHaveBeenCalledOnce();
        vi.mocked(useVerifiedChatSession).mockReturnValue({ ...identity, verificationState: "verified" });
        view.rerender(<AuthorChat {...defaultProps}/>);
        expect(screen.getByRole("textbox")).toHaveValue("Private thought");
        expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
        expect(vi.mocked(useChat).mock.results.at(-1)?.value.sendMessage).not.toHaveBeenCalled();
    });

    it("keeps passage suggestions editable and waits for Send", async () => {
        const sendMessage = vi.fn();
        vi.mocked(useChat).mockReturnValue({ messages: [], sendMessage, status: "ready" } as unknown as ReturnType<typeof useChat>);
        const passage = { segmentId: "seg", text: "Rest helps.", anchorStart: 0, anchorEnd: 11 };
        render(<AuthorChat {...defaultProps} passage={passage} />);
        expect(screen.getByText(passage.text)).toBeInTheDocument();
        fireEvent.click(screen.getByText("How could I apply this idea?"));
        const field = screen.getByRole("textbox", { name: "Ask about this passage" });
        expect(field).toHaveValue("How could I apply this idea?");
        fireEvent.keyDown(field, { key: "Enter" });
        expect(sendMessage).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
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

        expect(mockSendMessage).toHaveBeenCalledWith({ id: expect.any(String), role: "user", parts: [{ type: "text", text: "Hello there" }] });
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

        expect(mockSendMessage).toHaveBeenCalledWith({ id: expect.any(String), role: "user", parts: [{ type: "text", text: "What would a skeptic say?" }] });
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
                    metadata: { authorChatTurn: "a".repeat(43) },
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
                    metadata: { authorChatTurn: "b".repeat(43) },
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
                    metadata: { authorChatTurn: "b".repeat(43) },
                },
            ],
            sendMessage: mockSendMessage,
            status: "ready",
            error: null,
        });

        render(<AuthorChat {...defaultProps} />);

        fireEvent.click(screen.getByRole("button", { name: "Give me an example" }));

        expect(mockSendMessage).toHaveBeenCalledWith({ id: expect.any(String), role: "user", parts: [{ type: "text", text: "Give me a concrete real-world example of your last point." }] });
    });

    it("does not suggest discussing a clarification or revive a previous answer's controls", () => {
        (useChat as ReturnType<typeof vi.fn>).mockReturnValue({
            messages: [
                { id: "a1", role: "assistant", content: "Earlier answer", metadata: { authorChatTurn: "a".repeat(43) } },
                { id: "u2", role: "user", content: "Another topic" },
                { id: "a2", role: "assistant", content: "Which idea are you asking about?" },
            ],
            sendMessage: vi.fn(), status: "ready", error: null,
        });
        render(<AuthorChat {...defaultProps} />);
        expect(screen.getByText("Which idea are you asking about?")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "What's the counterargument?" })).not.toBeInTheDocument();
    });

    it("hides follow-up actions while a response is streaming", () => {
        (useChat as any).mockReturnValue({
            messages: [
                {
                    id: "a2",
                    role: "assistant",
                    content: "Latest assistant answer",
                    metadata: { authorChatTurn: "b".repeat(43) },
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
        expect(screen.getByText("Something went wrong. Please try asking again.")).toBeVisible();
        expect(screen.getByRole("status", { name: "Reader response status" })).toHaveTextContent("Request failed.");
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
    it("announces response state without exposing streamed text or stealing focus", () => {
        const update = (status: string, text = "", error: Error | null = null) => {
            vi.mocked(useChat).mockReturnValue({
                messages: [{ id: "q", role: "user", parts: [{ type: "text", text: "Question" }] },
                    ...(text ? [{ id: "a", role: "assistant", parts: [{ type: "text", text }] }] : [])],
                sendMessage: vi.fn(), status, error,
            } as unknown as ReturnType<typeof useChat>);
        };
        update("submitted");
        const view = render(<AuthorChat {...defaultProps}/>);
        const live = screen.getByRole("status", { name: "Reader response status" });
        expect(live).toHaveAttribute("aria-live", "polite");
        expect(live).toHaveAttribute("aria-atomic", "true");
        expect(live).not.toBeEmptyDOMElement();
        const composer = screen.getByRole("textbox");
        composer.focus();
        update("streaming", "Partial answer");
        view.rerender(<AuthorChat {...defaultProps}/>);
        expect(live).toHaveTextContent("Receiving your response");
        expect(live).not.toHaveTextContent("Partial answer");
        update("ready", "Final answer");
        view.rerender(<AuthorChat {...defaultProps}/>);
        expect(live).toHaveTextContent("Response ready.");
        expect(composer).toHaveFocus();
        update("error", "", new Error("Unavailable"));
        view.rerender(<AuthorChat {...defaultProps}/>);
        expect(live).toHaveTextContent("Request failed.");
        expect(live).not.toHaveTextContent("Response ready.");
        expect(composer).toHaveFocus();
        expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    });
});
