"use client";

import { useCallback, useEffect, useState } from "react";
import { findSegmentElement, getTrimmedSelection, type ReaderPassage } from "./selection-utils";

export type SelectionInfo = ReaderPassage & { range: Range; rect: DOMRect; scrollY: number };

// An optimistic highlight can replace the selected text nodes before the
// saved mark arrives. Keep its last document position during that handoff.
export function passageRect(selection: SelectionInfo, savedId: string | null) {
    const mark = savedId && document.querySelector<HTMLElement>(`mark[data-id="${CSS.escape(savedId)}"]`);
    const current = mark ? mark.getBoundingClientRect() : selection.range.getBoundingClientRect?.();
    if (current?.height && (mark || !selection.range.collapsed)) return current;
    const { left, top, width, height } = selection.rect;
    return new DOMRect(left, top + selection.scrollY - window.scrollY, width, height);
}

// SegmentAccordion turns short taps into native ranges. Treat drag, keyboard
// and sentence selections alike and freeze the target while the user edits it.
export function useReaderSelection(locked: boolean, onSelecting?: (active: boolean) => void, onSelected?: () => void) {
    const [selection, setSelection] = useState<SelectionInfo | null>(null);
    const clear = useCallback(() => {
        window.getSelection()?.removeAllRanges();
        setSelection(null);
    }, []);

    useEffect(() => {
        if (locked) return;
        let timer: number | undefined;
        let dragging = false;
        let source: HTMLElement | null = null;
        const release = () => {
            if (!source) return;
            source.removeAttribute("data-reader-selecting");
            source = null;
            onSelecting?.(false);
        };
        const read = () => {
            const native = window.getSelection();
            const range = native?.rangeCount && !native.isCollapsed ? native.getRangeAt(0) : null;
            const root = range && findSegmentElement(range.startContainer);
            if (!range || !root?.dataset.segmentId || !root.isConnected ||
                root !== findSegmentElement(range.endContainer) || root.closest("[inert]")) {
                setSelection(null);
                return;
            }
            const selected = getTrimmedSelection(range, root);
            if (selected) onSelected?.();
            const rect = range.getBoundingClientRect?.() ?? root.getBoundingClientRect();
            setSelection(selected ? { ...selected, segmentId: root.dataset.segmentId, range, rect, scrollY: window.scrollY } : null);
        };
        const schedule = () => {
            window.clearTimeout(timer);
            if (dragging || document.activeElement?.closest("[data-selection-controls]")) return;
            timer = window.setTimeout(read, 120);
        };
        const start = (e: PointerEvent) => {
            if ((e.target as Element)?.closest?.("[data-selection-controls], .reader-audio-mini-dock")) return;
            release();
            source = findSegmentElement(e.target as Node);
            if (source) {
                source.setAttribute("data-reader-selecting", "");
                onSelecting?.(true);
            }
            dragging = true;
            window.clearTimeout(timer);
            setSelection(null);
        };
        const end = () => {
            // Commit a native selection before releasing the temporary hold.
            // A cancelled scroll gesture must never disable Follow by itself.
            if (source && !window.getSelection()?.isCollapsed) read();
            release();
            dragging = false;
            schedule();
        };
        const keydown = (e: KeyboardEvent) => {
            if (e.defaultPrevented) return;
            const group = document.querySelector('[aria-label="Passage actions"]');
            if (!group) return;
            if (e.key === "Escape") {
                window.clearTimeout(timer);
                clear();
            }
            if (e.key === "Tab" && !e.shiftKey && document.activeElement === document.body) {
                group.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
                e.preventDefault();
            }
        };
        document.addEventListener("pointerdown", start);
        document.addEventListener("pointerup", end);
        document.addEventListener("pointercancel", end);
        document.addEventListener("keydown", keydown);
        document.addEventListener("selectionchange", schedule);
        document.addEventListener("mouseup", schedule);
        document.addEventListener("touchend", schedule);
        return () => {
            release();
            window.clearTimeout(timer);
            document.removeEventListener("pointerdown", start);
            document.removeEventListener("pointerup", end);
            document.removeEventListener("pointercancel", end);
            document.removeEventListener("keydown", keydown);
            document.removeEventListener("selectionchange", schedule);
            document.removeEventListener("mouseup", schedule);
            document.removeEventListener("touchend", schedule);
        };
    }, [clear, locked, onSelecting, onSelected]);

    return { selection, clear };
}
