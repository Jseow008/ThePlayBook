"use client";

import { useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { buildSavedHighlightCopy } from "@/lib/saved-highlight-copy";

type SavedNoteCopyButtonProps = {
    item: Parameters<typeof buildSavedHighlightCopy>[0];
    passageHref: string | null;
    onMenuCopy?: () => void;
};

export function SavedNoteCopyButton({ item, passageHref, onMenuCopy }: SavedNoteCopyButtonProps) {
    const [isCopying, setIsCopying] = useState(false);

    const copy = async () => {
        setIsCopying(true);
        try {
            if (!navigator.clipboard?.writeText) {
                toast.error("Clipboard access is unavailable in this browser.");
                return;
            }
            const text = buildSavedHighlightCopy(item, passageHref, window.location.origin);
            await navigator.clipboard.writeText(text);
            toast.success("Copied");
            onMenuCopy?.();
        } catch {
            toast.error("Could not copy. Check clipboard access and try again.");
        } finally {
            setIsCopying(false);
        }
    };

    return (
        <button
            type="button"
            role={onMenuCopy ? "menuitem" : undefined}
            onClick={copy}
            disabled={isCopying}
            aria-busy={isCopying}
            aria-label="Copy with source"
            title="Copy saved quotation, note and source"
            className={`app-focus inline-flex min-h-11 items-center gap-2 rounded-md p-2 text-sm transition-colors hover:bg-background/40 hover:text-foreground disabled:cursor-wait disabled:opacity-60 ${onMenuCopy ? "text-foreground" : "size-11 justify-center text-muted-foreground"}`}
        >
            {isCopying ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Copy aria-hidden="true" className="size-4" />}
            {onMenuCopy && "Copy with source"}
        </button>
    );
}
