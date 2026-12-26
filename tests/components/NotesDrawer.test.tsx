import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NotesDrawer } from "@/components/reader/NotesDrawer";
import { ReaderHeaderSlot } from "@/components/ui/ReaderHeaderSlot";
import { vi } from "vitest";
import type { HighlightWithContent } from "@/hooks/useHighlights";

const {
    deleteHighlightMock,
    updateHighlightMock,
    toastSuccessMock,
    toastErrorMock,
} = vi.hoisted(() => ({
    deleteHighlightMock: vi.fn(),
    updateHighlightMock: vi.fn(),
    toastSuccessMock: vi.fn(),
    toastErrorMock: vi.fn(),
}));

vi.mock("@/hooks/useHighlights", () => ({
    useDeleteHighlight: () => ({
        mutateAsync: deleteHighlightMock,
        isPending: false,
    }),
    useUpdateHighlight: () => ({
        mutateAsync: updateHighlightMock,
        isPending: false,
    }),
}));

vi.mock("@/hooks/useReaderSettings", () => ({
    useReaderSettings: () => ({
        readerTheme: "light",
    }),
}));

vi.mock("sonner", () => ({
    toast: {
        success: toastSuccessMock,
        error: toastErrorMock,
    },
}));

describe("NotesDrawer", () => {
    const onHighlightJump = vi.fn();
    const onOpenChange = vi.fn();

    const highlights: HighlightWithContent[] = [
        {
            id: "highlight-1",
            user_id: "user-1",
            content_revision: null, content_item_id: "content-1",
            segment_id: "seg-1",
            highlighted_text: "The highlighted passage",
            note_body: "My note body",
            color: "blue",
            anchor_start: 0,
            anchor_end: 10,
            created_at: "2026-03-11T12:00:00.000Z",
            updated_at: null,
            content_item: null,
            segment: null,
        },
        {
            id: "highlight-2",
            user_id: "user-1",
            content_revision: null, content_item_id: "content-1",
            segment_id: "seg-2",
            highlighted_text: "A second highlight",
            note_body: null,
            color: "yellow",
            anchor_start: 20,
            anchor_end: 30,
            created_at: "2026-03-10T12:00:00.000Z",
            updated_at: null,
            content_item: null,
            segment: null,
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
            content_item: null,
            segment: null,
        },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.style.overflow = "";
        document.documentElement.style.overflow = "";
    });

    it("keeps one mobile opener clear of audio and allows switching to the header and back", async () => {
        const slot = document.createElement("div");
        document.body.append(slot);
        try {
            const drawer = (isOpen: boolean) => (
                <NotesDrawer
                    isOpen={isOpen}
                    onOpenChange={onOpenChange}
                    highlights={highlights}
                    isLoading={false}
                    hasError={false}
                    sections={[]}
                    isAudioMiniPlayerVisible
                    onHighlightJump={onHighlightJump}
                />
            );
            const { rerender } = render(<ReaderHeaderSlot.Provider value={slot}>{drawer(false)}</ReaderHeaderSlot.Provider>);
            const floating = await screen.findByRole("button", { name: "Open notes drawer" });
            expect(floating.parentElement).toHaveClass("notes-button-bounds");
            expect(floating.parentElement).toHaveAttribute("data-audio-docked", "true");
            rerender(<ReaderHeaderSlot.Provider value={slot}>{drawer(true)}</ReaderHeaderSlot.Provider>);
            const select = screen.getByRole("combobox", { name: "Notes button" });
            fireEvent.change(select, { target: { value: "header" } });
            const opener = await screen.findByRole("button", { name: "Open notes drawer" });
            expect(slot).toContainElement(opener);
            expect(opener).toHaveTextContent(String(highlights.length));
            expect(document.querySelector(".notes-drawer-motion-anchor")).toBeNull();
            fireEvent.change(select, { target: { value: "left:50" } });
            expect(slot).toBeEmptyDOMElement();
            expect(screen.getByRole("button", { name: "Open notes drawer" }).parentElement).toHaveClass("notes-button-bounds");
        } finally {
            localStorage.removeItem("netflux:reader:notes-position:v1");
            slot.remove();
        }
    });

    it("keeps the floating toggle clear of safe area and audio mini-player", async () => {
        const { rerender } = render(
            <NotesDrawer
                isOpen={false}
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[]}
                onHighlightJump={onHighlightJump}
            />
        );

        const toggle = await screen.findByRole("button", { name: /open notes drawer/i });
        expect(toggle.parentElement).toHaveClass(
            "bottom-[calc(2rem+var(--safe-area-bottom))]"
        );

        rerender(
            <NotesDrawer
                isOpen={false}
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[]}
                isAudioMiniPlayerVisible
                onHighlightJump={onHighlightJump}
            />
        );

        expect(toggle.parentElement).toHaveClass(
            "bottom-[calc(8.5rem+var(--safe-area-bottom))]"
        );
    });

    it("renders navigation-first cards with source context and note content", async () => {
        render(
            <NotesDrawer
                isOpen
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[
                    { id: "seg-1", title: "Introduction" },
                    { id: "seg-2", title: "Chapter 1" },
                    { id: "seg-3", title: "Appendix" },
                ]}
                activeHighlightId="highlight-1"
                onHighlightJump={onHighlightJump}
            />
        );

        fireEvent.click(await screen.findByRole("button", { name: /open notes drawer/i }));

        const activeRow = screen.getByRole("button", { name: /note introduction/i });
        const quote = await screen.findByText(/highlighted passage/i);

        expect(activeRow).toHaveAttribute("data-active", "true");
        expect(activeRow.className).not.toContain("border");
        expect(activeRow.className).toContain("bg-card/50");
        expect(quote).toBeInTheDocument();
        expect(screen.getByText("My note body")).toBeInTheDocument();
        expect(screen.getByText("Introduction")).toBeInTheDocument();
        expect(screen.getByText("Your note")).toBeInTheDocument();
        expect(screen.getAllByText("Open passage")).toHaveLength(highlights.length);
        expect(screen.getByText("3 saved")).toBeInTheDocument();
        expect(document.querySelectorAll('[data-highlight-rail="true"]').length).toBe(highlights.length);
        expect(document.querySelector('[data-highlight-quote="true"]')?.className).toContain("font-serif");
        expect(screen.queryByText("?")).not.toBeInTheDocument();
    });

    it("applies dialog semantics, scroll lock, and Escape close behavior when open", async () => {
        render(
            <NotesDrawer
                isOpen
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[]}
                onHighlightJump={onHighlightJump}
            />
        );

        const dialog = await screen.findByRole("dialog", { name: /highlights & notes/i });

        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(document.body.style.overflow).toBe("hidden");

        fireEvent.keyDown(document, { key: "Escape" });

        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("marks drawer motion surfaces for reduced-motion browser handling", async () => {
        // Structural smoke test only: JSDOM does not evaluate prefers-reduced-motion.
        // Browser behavior is covered by the reduced-motion Playwright spec.
        render(
            <NotesDrawer
                isOpen
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[]}
                onHighlightJump={onHighlightJump}
            />
        );

        const opener = await screen.findByRole("button", { name: /open notes drawer/i });
        const dialog = await screen.findByRole("dialog", { name: /highlights & notes/i });

        expect(opener).toHaveClass("notes-drawer-motion-opener");
        expect(opener).toHaveClass("motion-reduce:hover:translate-y-0");
        expect(opener.parentElement).toHaveClass("notes-drawer-motion-anchor");
        expect(dialog).toHaveClass("notes-drawer-motion-panel");
        expect(dialog).toHaveClass("motion-reduce:transition-none");
    });

    it("jumps on card tap and keeps delete isolated", async () => {
        deleteHighlightMock.mockResolvedValue("highlight-1");
        onHighlightJump.mockResolvedValue(undefined);

        render(
            <NotesDrawer
                isOpen
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[
                    { id: "seg-1", title: "Introduction" },
                    { id: "seg-2", title: "Chapter 1" },
                    { id: "seg-3", title: "Appendix" },
                ]}
                onHighlightJump={onHighlightJump}
            />
        );

        fireEvent.click(await screen.findByRole("button", { name: /open notes drawer/i }));
        expect(screen.queryByRole("button", { name: /delete note from introduction/i })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /more options for introduction/i }));
        fireEvent.click(await screen.findByRole("button", { name: /delete note from introduction/i }));

        await waitFor(() => {
            expect(deleteHighlightMock).toHaveBeenCalledWith("highlight-1");
        });
        expect(onHighlightJump).not.toHaveBeenCalled();

        const jumpButton = screen.getByRole("button", { name: /note introduction/i });
        fireEvent.click(jumpButton);

        await waitFor(() => {
            expect(onHighlightJump).toHaveBeenCalledWith("highlight-1");
        });
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it.each([true, false])("offers a return only when the passage was located (%s)", async located => {
        onHighlightJump.mockResolvedValueOnce(located);
        const props = { onOpenChange, onHighlightJump, highlights, isLoading: false, hasError: false,
            sections: [{ id: "seg-1", title: "Introduction" }] };
        const { rerender } = render(<NotesDrawer {...props} isOpen />);
        fireEvent.click(await screen.findByRole("button", { name: /open passage in introduction/i }));
        expect(onOpenChange).toHaveBeenCalledWith(false);
        rerender(<NotesDrawer {...props} isOpen={false} />);
        if (located) {
            fireEvent.click(await screen.findByRole("button", { name: "Back to notes" }));
            expect(onOpenChange).toHaveBeenLastCalledWith(true);
        } else {
            await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith(expect.stringContaining("Could not locate")));
            expect(screen.queryByRole("button", { name: "Back to notes" })).not.toBeInTheDocument();
        }
    });

    it("places the return shortcut in the mobile header while the Notes opener stays floating", async () => {
        const slot = document.createElement("div");
        document.body.append(slot);
        try {
            onHighlightJump.mockResolvedValueOnce(true);
            const drawer = (isOpen: boolean) => (
                <ReaderHeaderSlot.Provider value={slot}>
                    <NotesDrawer isOpen={isOpen} onOpenChange={onOpenChange} onHighlightJump={onHighlightJump}
                        highlights={highlights} isLoading={false} hasError={false}
                        sections={[{ id: "seg-1", title: "Introduction" }]} />
                </ReaderHeaderSlot.Provider>
            );
            const { rerender } = render(drawer(true));
            fireEvent.click(await screen.findByRole("button", { name: /open passage in introduction/i }));
            rerender(drawer(false));
            const back = await screen.findByRole("button", { name: "Back to notes" });
            expect(slot).toContainElement(back);
            expect(slot).not.toContainElement(screen.getByRole("button", { name: "Open notes drawer" }));
            fireEvent.click(back);
            expect(onOpenChange).toHaveBeenLastCalledWith(true);
            rerender(drawer(true));
            expect(slot).toBeEmptyDOMElement();
        } finally {
            slot.remove();
        }
    });

    it("closes More options before the drawer and returns keyboard focus", async () => {
        render(<NotesDrawer isOpen onOpenChange={onOpenChange} onHighlightJump={onHighlightJump}
            highlights={highlights} isLoading={false} hasError={false}
            sections={[{ id: "seg-1", title: "Introduction" }]} />);
        const options = await screen.findByRole("button", { name: /more options for introduction/i });
        options.focus();
        fireEvent.click(options);
        const remove = await screen.findByRole("button", { name: /delete note from introduction/i });
        remove.focus();
        fireEvent.keyDown(remove, { key: "Escape" });
        expect(options).toHaveFocus();
        expect(options).toHaveAttribute("aria-expanded", "false");
        expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("treats whitespace-only notes as plain highlights", async () => {
        render(
            <NotesDrawer
                isOpen
                onOpenChange={onOpenChange}
                highlights={highlights}
                isLoading={false}
                hasError={false}
                sections={[
                    { id: "seg-1", title: "Introduction" },
                    { id: "seg-2", title: "Chapter 1" },
                    { id: "seg-3", title: "Appendix" },
                ]}
                onHighlightJump={onHighlightJump}
            />
        );

        fireEvent.click(await screen.findByRole("button", { name: /open notes drawer/i }));

        expect(screen.getByRole("button", { name: /highlight appendix/i })).toBeInTheDocument();
        expect(screen.queryByText("   ")).not.toBeInTheDocument();
    });
});

vi.mock("@/hooks/useAuthUser", () => ({ useAuthSessionIdentity: () => ({ user: { id: "user-1" }, sessionEpoch: 0 }) }));
