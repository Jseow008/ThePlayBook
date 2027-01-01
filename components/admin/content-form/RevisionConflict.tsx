"use client";

import { useEffect, useRef, useState } from "react";
import type { ContentFormData } from "./types";

export function RevisionConflict({ latestId, edits }: { latestId: string; edits: ContentFormData }) {
    const alert = useRef<HTMLParagraphElement>(null);
    const [copied, setCopied] = useState<ContentFormData>();
    const [manual, setManual] = useState(false);

    useEffect(() => {
        alert.current?.focus();
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = true;
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, []);

    // Keep the draft in this tab. Never store an unpublished revision in shared browser storage.
    const snapshot = () => JSON.stringify(edits, (key, value) =>
        key === "client_id" || key === "source_updated_at" ? undefined : value, 2);
    const copy = async () => {
        setCopied(undefined);
        try {
            await navigator.clipboard.writeText(snapshot());
            setCopied(edits);
            setManual(false);
        } catch {
            setManual(true);
        }
    };

    return <section className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-zinc-900">
        <p role="alert" tabIndex={-1} ref={alert} className="focus-ring font-semibold">
            This revision could not be saved. Your edits are still in this tab.
        </p>
        <p>Copy your edits before leaving. Open the latest version in another tab, compare your changes and review them there before publishing.</p>
        <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="focus-ring min-h-11 rounded-lg bg-zinc-900 px-4 font-medium text-white" onClick={copy}>
                Copy edits
            </button>
            <a className="focus-ring inline-flex min-h-11 items-center underline" target="_blank" rel="noopener noreferrer"
                href={`/admin/content/${encodeURIComponent(latestId)}/edit`}>Open latest version in new tab</a>
        </div>
        {copied === edits && <p role="status">Edits copied.</p>}
        {manual && <>
            <p role="status">Clipboard unavailable. Select and copy your edits below.</p>
            <textarea readOnly aria-label="Unsaved edits" className="focus-ring h-32 w-full rounded-lg bg-white p-2"
                onFocus={event => event.currentTarget.select()} value={snapshot()} />
        </>}
    </section>;
}
