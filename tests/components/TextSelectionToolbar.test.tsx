import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TextSelectionToolbar } from "@/components/reader/TextSelectionToolbar";
import { HighlightConflictError } from "@/hooks/useHighlights";
import { clearNoteDrafts } from "@/lib/note-draft";

vi.mock("@/hooks/useReaderSettings", () => ({ useReaderSettings: () => ({ readerTheme: "dark" }) }));

const mocks = vi.hoisted(() => ({
    loadHighlight: vi.fn(),
    createHighlight: vi.fn(),
    updateHighlight: vi.fn(),
    toastInfo: vi.fn(),
    toastSuccess: vi.fn(),
    toastWarning: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock("@/hooks/useHighlights", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/hooks/useHighlights")>();
    return {
        ...actual,
        loadHighlightForUpdate: mocks.loadHighlight,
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
vi.mock("sonner", () => ({
    toast: {
        info: mocks.toastInfo,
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
    Object.defineProperty(range, "getBoundingClientRect", {
        value: () => ({
            top: 100,
            left: 100,
            width: 120,
            height: 20,
            right: 220,
            bottom: 120,
            x: 100,
            y: 100,
            toJSON: () => ({}),
        }),
    });

    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    fireEvent.mouseUp(document);
}

describe("TextSelectionToolbar overlap handling", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.getSelection()?.removeAllRanges();
        mocks.updateHighlight.mockResolvedValue({ id: "highlight-existing" });
    });

    it("opens only the selected words in Ask AI without writing a highlight", async () => {
        const ask = vi.fn();
        const { container } = render(<>
            <div data-segment-id="s">Alpha Alpha</div>
            <TextSelectionToolbar contentItemId="content-1" onAsk={ask} />
        </>);
        selectSegmentText(container.querySelector("[data-segment-id]")!, 6, 11);
        fireEvent.click(await screen.findByRole("button", { name: "Ask AI" }));
        expect(ask).toHaveBeenCalledWith({ segmentId: "s", text: "Alpha", anchorStart: 6, anchorEnd: 11 });
        expect(mocks.createHighlight).not.toHaveBeenCalled();
    });

    it("treats an exact duplicate as already highlighted", async () => {
        mocks.createHighlight.mockResolvedValue({
            highlight: { id: "highlight-existing" },
            disposition: "existing",
        });

        const { container } = render(
            <>
                <div data-segment-id="segment-1">Alpha Beta</div>
                <TextSelectionToolbar contentItemId="content-1" />
            </>
        );

        selectSegmentText(container.querySelector("[data-segment-id]")!, 0, 5);
        await screen.findByRole("button", { name: "Highlight text" });
        fireEvent.click(screen.getByRole("button", { name: "Highlight text" }));

        await waitFor(() => expect(mocks.toastInfo).toHaveBeenCalledWith("Already highlighted"));
        expect(mocks.updateHighlight).not.toHaveBeenCalled();
    });

    it("offers to replace an overlapping highlight", async () => {
        mocks.createHighlight.mockRejectedValue(
            new HighlightConflictError("Overlap", {
                existingHighlightId: "highlight-existing",
                relationship: "contained",
            })
        );

        const { container } = render(
            <>
                <div data-segment-id="segment-1">Alpha Beta</div>
                <TextSelectionToolbar contentItemId="content-1" />
            </>
        );

        selectSegmentText(container.querySelector("[data-segment-id]")!, 6, 10);
        await screen.findByRole("button", { name: "Highlight text" });
        fireEvent.click(screen.getByRole("button", { name: "Highlight text" }));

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

describe("Reader note save recovery", () => {
    const saved = {
        id: "saved", user_id: "user-1", content_item_id: "book", content_revision: "revision",
        segment_id: "first", highlighted_text: "Alpha", anchor_start: 0, anchor_end: 5,
        note_body: "Personal note", color: "yellow", updated_at: "before",
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.createHighlight.mockReset();
        window.getSelection()?.removeAllRanges();
        vi.spyOn(window, "confirm").mockReturnValue(false);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        clearNoteDrafts();
    });

    async function openEditor(mobile = false) {
        const { container } = render(<>
            <div data-segment-id="first">Alpha Beta</div>
            <TextSelectionToolbar contentItemId="book" contentRevision="revision" mobile={mobile} />
        </>);
        const reopen = async () => {
            selectSegmentText(container.querySelector("[data-segment-id]")!, 0, 5);
            fireEvent.click(await screen.findByRole("button", { name: "Add note" }));
            return within(await screen.findByRole("dialog", { name: "Add note" }));
        };
        const editor = await reopen();
        const field = editor.getByRole("textbox");
        fireEvent.change(field, { target: { value: saved.note_body } });
        const save = () => fireEvent.click(editor.getByRole("button", { name: "Save note" }));
        return { editor, field, save, reopen };
    }

    it("keeps a pending mobile note read-only through five seconds and sends only one write", async () => {
        const receipt = Promise.withResolvers<unknown>();
        mocks.createHighlight.mockReturnValueOnce(receipt.promise);
        const { save, editor, field } = await openEditor(true);
        vi.useFakeTimers();
        try {
            save();
            save();
            await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
            expect(field).toHaveValue(saved.note_body);
            expect(field).toHaveAttribute("readonly");
            expect(editor.getByRole("status")).toHaveTextContent("Saving note");
            expect(editor.getByRole("button", { name: "Save note" })).toBeDisabled();
            expect(mocks.createHighlight).toHaveBeenCalledTimes(1);
            await act(async () => { receipt.resolve({ disposition: "created", highlight: saved }); });
            expect(screen.queryByRole("dialog")).toBeNull();
        } finally { vi.useRealTimers(); }
    });

    it("keeps a lost-response draft on mobile and accepts an identical retry without another write", async () => {
        mocks.createHighlight.mockRejectedValueOnce(new TypeError("Failed to fetch"))
            .mockResolvedValueOnce({ disposition: "existing", highlight: saved });
        const { editor, field, save } = await openEditor(true);
        save();
        expect(await editor.findByRole("alert")).toHaveTextContent("Could not confirm save");
        expect(field).toHaveValue(saved.note_body);
        expect(mocks.createHighlight).toHaveBeenCalledTimes(1);
        save();
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(mocks.createHighlight).toHaveBeenCalledTimes(2);
        expect(window.confirm).not.toHaveBeenCalled();
        expect(mocks.updateHighlight).not.toHaveBeenCalled();
    });

    it("clears the previous error when reopening the same draft", async () => {
        mocks.createHighlight.mockRejectedValueOnce(new Error("Too many requests."));
        const { editor, save, reopen } = await openEditor();
        save();
        expect(await editor.findByRole("alert")).toHaveTextContent("Too many requests.");
        fireEvent.click(editor.getByRole("button", { name: "Close note composer" }));
        const next = await reopen();
        expect(next.queryByRole("alert")).toBeNull();
        expect(next.getByRole("textbox")).toHaveValue(saved.note_body);
    });

    it("requires confirmation and a current baseline to change a different saved note", async () => {
        const other = { ...saved, note_body: "Changed on another device" };
        mocks.createHighlight.mockResolvedValue({ disposition: "existing", highlight: other });
        const { save, field } = await openEditor();
        save();
        await waitFor(() => expect(window.confirm).toHaveBeenCalledOnce());
        expect(mocks.updateHighlight).not.toHaveBeenCalled();
        expect(field).toHaveValue(saved.note_body);
        vi.mocked(window.confirm).mockReturnValue(true);
        save();
        await waitFor(() => expect(mocks.updateHighlight).toHaveBeenCalledWith({
            expected: other, expected_user_id: saved.user_id, id: saved.id, note_body: saved.note_body, color: saved.color,
        }));
    });

    it.each([{ user_id: "other" }, { anchor_start: 9 }, { content_revision: "stale" }])(
        "rejects an existing row with a mismatched target %o", async mismatch => {
            mocks.createHighlight.mockResolvedValueOnce({ disposition: "existing", highlight: { ...saved, ...mismatch } });
            const { save, editor, field } = await openEditor();
            save();
            expect(await editor.findByRole("alert")).toHaveTextContent("saved passage differs");
            expect(field).toHaveValue(saved.note_body);
            expect(mocks.updateHighlight).not.toHaveBeenCalled();
            expect(window.confirm).not.toHaveBeenCalled();
        }
    );

    it("keeps the overlap action in the modal and checks the current note before replacement", async () => {
        mocks.createHighlight.mockRejectedValueOnce(new HighlightConflictError("Overlap", {
            existingHighlightId: saved.id, relationship: "contains",
        }));
        let finishCheck!: () => void;
        mocks.loadHighlight.mockReturnValueOnce(new Promise(resolve => {
            finishCheck = () => resolve({ ...saved, anchor_end: 4, highlighted_text: "Alph" });
        }));
        const { editor, field, save } = await openEditor(true);
        save();
        const replace = await editor.findByRole("button", { name: "Replace highlight" });
        fireEvent.click(replace);
        fireEvent.click(replace);
        expect(mocks.loadHighlight).toHaveBeenCalledExactlyOnceWith(saved.id);
        expect(field).toHaveAttribute("readonly");
        expect(editor.getByRole("button", { name: "Save note" })).toBeDisabled();
        expect(editor.getByRole("button", { name: "Close note composer" })).toBeDisabled();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(field).toBeInTheDocument();
        await act(async () => finishCheck());
        expect(window.confirm).toHaveBeenCalledOnce();
        expect(mocks.updateHighlight).not.toHaveBeenCalled();
        expect(field).not.toHaveAttribute("readonly");
        expect(field).toHaveValue(saved.note_body);
    });
});
