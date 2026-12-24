"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Highlighter, StickyNote, X } from "lucide-react";
import { toast } from "sonner";
import { AskAIIcon } from "@/components/ui/AskAIIcon";
import { useDeleteHighlight, useUpdateHighlight } from "@/hooks/useHighlights";
import { HighlightColors } from "./HighlightColors";
import type { HighlightColor } from "@/lib/highlight-utils";
import type { ReaderPassage } from "./selection-utils";

export type AskPassage = (passage: ReaderPassage) => void;

type ActionsProps = {
    passage: ReaderPassage;
    mobile?: boolean;
    pending: boolean;
    savedId: string | null;
    savedColor: HighlightColor;
    onHighlight: () => void;
    onNote: () => void;
    onAsk?: AskPassage;
    onClose: () => void;
};

function SavedPalette({ id, color, onClose, onColor, onBusy }: {
    color: HighlightColor;
    onBusy: (busy: boolean) => void;
    id: string;
    onClose: () => void;
    onColor: (color: HighlightColor) => void;
}) {
    const update = useUpdateHighlight();
    const remove = useDeleteHighlight();
    const busy = update.isPending || remove.isPending;
    useEffect(() => onBusy(busy), [busy, onBusy]);
    async function choose(next: HighlightColor) {
        try {
            await update.mutateAsync({ id, color: next });
            onColor(next);
        } catch {
            toast.error("Could not change highlight colour");
        }
    }
    async function undo() {
        try {
            await remove.mutateAsync(id);
            onClose();
        } catch {
            toast.error("Could not undo this highlight");
        }
    }
    return <>
        <div className="flex items-center justify-between border-b border-current/15 pl-2 text-sm">
            <span role="status">Highlight saved</span>
            <button type="button" className="app-focus ml-auto min-h-11 px-3 font-semibold text-selection-ink" disabled={busy} onClick={undo}>Undo</button>
            <button type="button" className="app-focus grid size-11 place-items-center" aria-label="Close highlight colours" onClick={onClose}><X size={18} /></button>
        </div>
        <HighlightColors value={color} disabled={busy} onChange={choose} />
    </>;
}

export function ReaderSelectionActions({ passage, mobile, pending, savedId, savedColor, onHighlight, onNote, onAsk, onClose, onColor }: ActionsProps & {
    onColor: (color: HighlightColor) => void;
}) {
    const [busy, setBusy] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!savedId) return;
        function dismiss(e: PointerEvent) {
            if ((e.target as Element)?.closest?.(".reader-audio-mini-dock")) return;
            if (!ref.current?.contains(e.target as Node)) onClose();
        }
        function escape(e: KeyboardEvent) {
            if (e.key === "Escape") onClose();
        }
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("keydown", escape);
        };
    }, [savedId, onClose]);

    async function copy() {
        try {
            await navigator.clipboard.writeText(passage.text);
            toast.success("Passage copied");
            onClose();
        } catch {
            toast.error("Could not copy. Select the text and use your device’s Copy command.");
        }
    }
    const cls = "app-focus flex min-h-11 items-center justify-center rounded-lg font-medium hover:bg-current/10 disabled:opacity-60 " +
        (mobile ? "min-w-0 flex-1 flex-col gap-1 py-2 text-[11px] min-[360px]:text-xs" : "gap-2 px-3 text-sm");
    const size = mobile ? 20 : 16;
    return <div ref={ref} data-selection-controls="" role="group" aria-label="Passage actions">
        {savedId && <SavedPalette key={savedId} id={savedId} color={savedColor} onBusy={setBusy} onClose={onClose} onColor={onColor} />}
        <div className="flex items-center">
            {!savedId && <button type="button" className={cls} onClick={onHighlight} disabled={pending || busy}
                aria-label="Highlight text">
                <Highlighter size={size} className="text-selection-ink" />Highlight
            </button>}
            <button type="button" className={cls} onClick={onNote} disabled={pending || busy}><StickyNote size={size} />Add note</button>
            <button type="button" className={cls} onClick={() => void copy()} disabled={pending || busy}><Copy size={size} />Copy</button>
            {onAsk && <>
                <span className="mx-1 h-6 w-px bg-current/20" />
                <button type="button" className={cls + " opacity-90"} disabled={pending || busy} onClick={() => {
                    const { segmentId, text, anchorStart, anchorEnd } = passage;
                    onClose();
                    onAsk({ segmentId, text, anchorStart, anchorEnd });
                }}><AskAIIcon size={size} aria-hidden="true" />Ask AI</button>
            </>}
        </div>
    </div>;
}
