import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TextSelectionToolbar } from "@/components/reader/TextSelectionToolbar";
import { HighlightConflictError } from "@/hooks/useHighlights";

const mocks = vi.hoisted(() => ({
    createHighlight: vi.fn(),
    removeHighlight: vi.fn(),
    updateHighlight: vi.fn(),
    toastSuccess: vi.fn(),
    toastWarning: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock("@/hooks/useHighlights", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/hooks/useHighlights")>();
    return {
        ...actual,
        useDeleteHighlight: () => ({ mutateAsync: mocks.removeHighlight, isPending: false }),
        useCreateHighlight: () => ({
            mutateAsync: mocks.createHighlight,
            isPending: false,
        }),
        useUpdateHighlight: () => ({
            mutateAsync: mocks.updateHighlight,
            isPending: false,
        }),
    };
});
vi.mock("@/hooks/useReaderSettings", () => ({
    useReaderSettings: () => ({ readerTheme: "dark" }),
}));

vi.mock("sonner", () => ({
    toast: {
        success: mocks.toastSuccess,
        warning: mocks.toastWarning,
        error: mocks.toastError,
    },
}));

function selectSegmentText(segment: HTMLElement, start: number, end: number) {
    const textNode = segment.firstChild;
    if (!textNode) throw new Error("Missing segment text node");

    const range = document.createRange();
    range.setStart(textNode, start);
    range.setEnd(textNode, end);

    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.touchEnd(document);
}

describe("MobileSelectionActions overlap handling", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.getSelection()?.removeAllRanges();
        mocks.updateHighlight.mockResolvedValue({ id: "highlight-existing" });
    });

    it("holds the player out of a prose drag and rejects text extending outside its section", async () => {
        const hold = vi.fn(), selected = vi.fn();
        const { container } = render(<>
            <div data-segment-id="s">Reader text</div>
            <div className="reader-audio-mini-dock">Audio title</div>
            <TextSelectionToolbar mobile contentItemId="c" onSelecting={hold} onPassageSelected={selected} />
        </>);
        const prose = container.querySelector<HTMLElement>("[data-segment-id]")!;
        const player = container.querySelector(".reader-audio-mini-dock")!;
        fireEvent.pointerDown(prose);
        expect(prose).toHaveAttribute("data-reader-selecting");
        expect(hold).toHaveBeenCalledWith(true);
        const range = document.createRange();
        range.setStart(prose.firstChild!, 0);
        range.setEnd(player.firstChild!, 4);
        window.getSelection()?.addRange(range);
        fireEvent.pointerUp(player);
        expect(prose).not.toHaveAttribute("data-reader-selecting");
        expect(hold).toHaveBeenLastCalledWith(false);
        expect(selected).not.toHaveBeenCalled();
        window.getSelection()?.removeAllRanges();
        fireEvent.pointerDown(prose);
        selectSegmentText(prose, 0, 6);
        fireEvent.pointerUp(prose);
        expect(selected).toHaveBeenCalled();
        expect(await screen.findByRole("button", { name: "Highlight text" })).toBeVisible();
        fireEvent.pointerDown(player);
        expect(screen.getByRole("button", { name: "Highlight text" })).toBeVisible();
    });

    it("keeps the passage in view when rotation reflows text above the header", async () => {
        const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
        try {
            const { container } = render(<>
                <div data-testid="mobile-header" />
                <div data-segment-id="seg">This sentence.</div>
                <TextSelectionToolbar mobile contentItemId="content-1" />
            </>);
            screen.getByTestId("mobile-header").getBoundingClientRect = () => new DOMRect(0, -56, 844, 56);
            selectSegmentText(container.querySelector("[data-segment-id]")!, 0, 14);
            const action = await screen.findByRole("button", { name: "Highlight text" });
            const panel = action.closest<HTMLElement>("[data-mobile-passage]")!;
            panel.getBoundingClientRect = () => new DOMRect(0, 300, 844, 90);
            const range = window.getSelection()!.getRangeAt(0);
            range.getBoundingClientRect = () => new DOMRect(32, -120, 280, 44);
            fireEvent(window, new Event("resize"));
            await waitFor(() => expect(scroll).toHaveBeenCalledWith({ top: -188, behavior: "instant" }));
        } finally {
            scroll.mockRestore();
        }
    });

    it("copies only the native sentence range produced by SegmentAccordion", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
        const { container } = render(<>
            <div data-segment-id="seg"><p>First. Choose me. Third.</p></div>
            <TextSelectionToolbar mobile contentItemId="content-1" contentTitle="Sample" sections={[]} onAsk={vi.fn()} />
        </>);
        const p = container.querySelector("p")!;
        try {
            Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
            selectSegmentText(p, 7, 17);
            const copy = await screen.findByRole("button", { name: "Copy" });
            expect(screen.getByRole("button", { name: "Ask AI" })).toBeVisible();
            fireEvent.click(copy);
            await waitFor(() => expect(writeText).toHaveBeenCalledWith("Choose me."));
            expect(mocks.createHighlight).not.toHaveBeenCalled();
        } finally {
            if (previous) Object.defineProperty(navigator, "clipboard", previous);
            else Reflect.deleteProperty(navigator, "clipboard");
        }
    });

    it("saves in yellow, remembers the next chosen colour and only undoes new records", async () => {
        const storage = new Map<string, string>();
        vi.mocked(localStorage.getItem).mockImplementation(key => storage.get(key) ?? null);
        vi.mocked(localStorage.setItem).mockImplementation((key, value) => { storage.set(key, value); });
        mocks.createHighlight.mockResolvedValueOnce({ highlight: { id: "new" }, disposition: "created" })
            .mockResolvedValueOnce({ highlight: { id: "old" }, disposition: "existing" });
        const { container } = render(<>
            <div data-segment-id="seg">Hello sentence</div>
            <TextSelectionToolbar contentItemId="content-1" mobile />
        </>);
        const segment = container.querySelector<HTMLElement>("[data-segment-id]")!;
        selectSegmentText(segment, 0, 5);
        fireEvent.click(await screen.findByRole("button", { name: "Highlight text" }));
        const green = await screen.findByRole("button", { name: "Set color to green" });
        expect(mocks.createHighlight).toHaveBeenCalledWith(expect.objectContaining({ color: "yellow" }));
        fireEvent.click(green);
        await waitFor(() => expect(green).toHaveAttribute("aria-pressed", "true"));
        expect(mocks.updateHighlight).toHaveBeenCalledWith({ id: "new", color: "green" });
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        await waitFor(() => expect(screen.queryByText("Undo")).toBeNull());
        expect(mocks.removeHighlight).toHaveBeenCalledWith("new");
        selectSegmentText(segment, 6, 14);
        fireEvent.click(await screen.findByRole("button", { name: "Highlight text" }));
        await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith("Already highlighted"));
        expect(mocks.createHighlight).toHaveBeenLastCalledWith(expect.objectContaining({ color: "green" }));
        expect(screen.queryByText("Undo")).toBeNull();
        vi.mocked(localStorage.getItem).mockReset();
        vi.mocked(localStorage.setItem).mockReset();
    });

    it("recovers a closed draft and does not create a note until Save", async () => {
        const { container } = render(<>
            <div data-segment-id="draft">Select me</div>
            <TextSelectionToolbar contentItemId="draft-content" mobile />
        </>);
        const reopen = async () => {
            selectSegmentText(container.querySelector("[data-segment-id]")!, 0, 9);
            fireEvent.click(await screen.findByRole("button", { name: "Add note" }));
            return screen.findByRole("textbox", { name: "Your note" });
        };
        fireEvent.change(await reopen(), { target: { value: "Draft on this page" } });
        fireEvent.click(screen.getByRole("button", { name: "Close note composer" }));
        expect(await reopen()).toHaveValue("Draft on this page");
        expect(mocks.createHighlight).not.toHaveBeenCalled();
        mocks.createHighlight.mockResolvedValueOnce({ highlight: { id: "new" }, disposition: "created" });
        fireEvent.click(screen.getByRole("button", { name: "Save note" }));
        await waitFor(() => expect(mocks.createHighlight).toHaveBeenCalledWith(expect.objectContaining({
            note_body: "Draft on this page", highlighted_text: "Select me",
        })));
    });

    it("reports an exact duplicate without creating another visible record", async () => {
        mocks.createHighlight.mockResolvedValue({
            highlight: { id: "highlight-existing" },
            disposition: "existing",
        });

        const { container } = render(
            <>
                <div data-segment-id="segment-1">Alpha Beta</div>
                <TextSelectionToolbar mobile
                    contentItemId="content-1"
                    contentTitle="Example"
                    sections={[{ id: "segment-1", title: "Section" }]}
                />
            </>
        );

        selectSegmentText(container.querySelector("[data-segment-id]")!, 0, 5);
        const saveButton = await screen.findByRole("button", { name: "Highlight text" });
        fireEvent.click(saveButton);

        await waitFor(() => {
            expect(mocks.toastSuccess).toHaveBeenCalledWith("Already highlighted");
        });
    });

    it("offers range replacement for an overlap", async () => {
        mocks.createHighlight.mockRejectedValue(
            new HighlightConflictError("Overlap", {
                existingHighlightId: "highlight-existing",
                relationship: "contained",
            })
        );

        const { container } = render(
            <>
                <div data-segment-id="segment-1">Alpha Beta</div>
                <TextSelectionToolbar mobile
                    contentItemId="content-1"
                    contentTitle="Example"
                    sections={[{ id: "segment-1", title: "Section" }]}
                />
            </>
        );

        selectSegmentText(container.querySelector("[data-segment-id]")!, 6, 10);
        fireEvent.click(await screen.findByRole("button", { name: "Highlight text" }));

        await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalledTimes(1));
        const toastOptions = mocks.toastWarning.mock.calls[0]?.[1] as {
            action?: { onClick?: () => void };
        };

        await act(async () => {
            toastOptions.action?.onClick?.();
        });

        await waitFor(() => {
            expect(mocks.updateHighlight).toHaveBeenCalledWith({
                id: "highlight-existing",
                highlighted_text: "Beta",
                anchor_start: 6,
                anchor_end: 10,
            });
        });
    });
});

vi.mock("@/hooks/useAuthUser", () => ({ useAuthSessionIdentity: () => ({ user: { id: "user-1" }, sessionEpoch: 0 }) }));
