export function findSegmentElement(node: Node | null): HTMLElement | null {
    let current: HTMLElement | null =
        node instanceof HTMLElement ? node : node?.parentElement ?? null;

    while (current && current !== document.body) {
        if (current.hasAttribute("data-segment-id")) {
            return current;
        }
        current = current.parentElement;
    }

    return null;
}

export function getTrimmedSelection(range: Range, segmentElement: HTMLElement) {
    const rawText = range.toString();
    const trimmedText = rawText.trim();

    if (!trimmedText) {
        return null;
    }

    const leadingWhitespace = rawText.match(/^\s*/)?.[0].length ?? 0;
    const trailingWhitespace = rawText.match(/\s*$/)?.[0].length ?? 0;

    const prefixRange = range.cloneRange();
    prefixRange.selectNodeContents(segmentElement);
    prefixRange.setEnd(range.startContainer, range.startOffset);

    const selectionStart = prefixRange.toString().length + leadingWhitespace;
    const selectionEnd = prefixRange.toString().length + rawText.length - trailingWhitespace;

    if (selectionEnd <= selectionStart) {
        return null;
    }

    return {
        text: trimmedText,
        anchorStart: selectionStart,
        anchorEnd: selectionEnd,
    };
}

// Use the rendered block for sentence boundaries, then translate back to the
// section's UTF-16 offsets. Inline links, emphasis and duplicate quotes matter.
export function sentenceAt(block: HTMLElement, node: Node, offset: number): Range | null {
    if (!block.contains(node)) return null;
    const before = document.createRange();
    before.selectNodeContents(block);
    before.setEnd(node, offset);
    const index = before.toString().length;
    const text = block.textContent || "";
    if (!text.trim()) return null;
    const parts = typeof Intl.Segmenter === "function"
        ? new Intl.Segmenter(document.documentElement.lang || "en", { granularity: "sentence" }).segment(text)
        : Array.from(text.matchAll(/[^.!?。！？]+[.!?。！？]*\s*/gu), match => ({ index: match.index, segment: match[0] }));
    for (const part of parts) {
        const start = part.index + part.segment.length - part.segment.trimStart().length;
        const end = part.index + part.segment.trimEnd().length;
        if (start >= end || index < part.index || (index >= part.index + part.segment.length && part.index + part.segment.length !== text.length)) continue;
        const range = document.createRange();
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        let pos = 0;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const next = pos + (n.textContent?.length ?? 0);
            if (pos <= start && start < next) range.setStart(n, start - pos);
            if (end <= next) {
                range.setEnd(n, end - pos);
                return range;
            }
            pos = next;
        }
    }
    return null;
}

export function tappedSentence(event: MouseEvent) {
    if (!(event.target instanceof Element) || event.target.closest("a,button,mark,input,textarea,select,pre,code,[contenteditable],[inert]")) return;
    const block = event.target.closest<HTMLElement>("p,li,blockquote,td,th");
    if (!block || !findSegmentElement(block)) return;
    const { clientX: x, clientY: y } = event;
    const caret = document.caretPositionFromPoint?.(x, y);
    const fallback = !caret && document.caretRangeFromPoint?.(x, y);
    const range = caret ? sentenceAt(block, caret.offsetNode, caret.offset)
        : fallback ? sentenceAt(block, fallback.startContainer, fallback.startOffset) : null;
    // A caret near the right margin can resolve to the last word on the line.
    if (range && Array.from(range.getClientRects()).some(r =>
        x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 3 && y <= r.bottom + 3)) return range;
}

export type ReaderPassage = {
    segmentId: string;
    text: string;
    anchorStart: number;
    anchorEnd: number;
};
