"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { passageRect, type SelectionInfo } from "./useReaderSelection";

export function MobileSelectionActions({ children, selection, savedId }: {
    children: ReactNode;
    selection: SelectionInfo;
    savedId: string | null;
}) {
    const panel = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const panelElement = panel.current;
        if (!panelElement) return;
        let frame: number;
        const align = () => {
            const top = panelElement.getBoundingClientRect().top;
            if (!top) return;
            const rect = passageRect(selection, savedId);
            const header = document.querySelector('[data-testid="mobile-header"]')?.getBoundingClientRect();
            // Scrolling up can reveal a previously hidden header.
            const limit = Math.max(0, header?.height ?? 0, header?.bottom ?? 0) + 12;
            const delta = Math.min(rect.top - limit, Math.max(0, rect.bottom - top + 12));
            if (Math.abs(delta) >= 1) window.scrollBy({ top: delta, behavior: "instant" });
        };
        const schedule = () => {
            window.cancelAnimationFrame(frame);
            frame = window.requestAnimationFrame(align);
        };
        // Rotation reflows the entire article, even when both orientations
        // use the same bottom toolbar. Leave ordinary reading scroll alone.
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
        observer?.observe(panelElement);
        const section = document.querySelector(`[data-segment-id="${CSS.escape(selection.segmentId)}"]`);
        if (section) observer?.observe(section);
        window.addEventListener("resize", schedule);
        schedule();
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", schedule);
            window.cancelAnimationFrame(frame);
        };
    }, [selection, savedId]);

    return (
        <div ref={panel} data-selection-controls="" data-mobile-passage=""
            className="fixed inset-x-0 bottom-0 z-[55] px-3 pb-[max(0.75rem,var(--safe-area-bottom))]"
            onMouseDown={e => e.preventDefault()}>
            <div className="rounded-[1.35rem] border border-foreground/20 bg-card p-1.5 shadow-2xl">
                {children}
            </div>
        </div>
    );
}
