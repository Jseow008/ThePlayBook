"use client";

import { useState } from "react";
import Link from "next/link";
import { useReadingProgress } from "@/hooks/useReadingProgress";

export function ReaderSyncStatus({ itemId, hasProgress, saveQueued, retrySave }: {
    itemId: string;
    hasProgress: boolean;
    saveQueued: boolean;
    retrySave?: () => void;
}) {
    const { recovery, hydrationIssue, getItemSyncStatus, retryHydration, reapplyIntent } = useReadingProgress();
    const [reviewOpen, setReviewOpen] = useState(false);
    const [applying, setApplying] = useState(false);
    const status = getItemSyncStatus(itemId);
    const change = recovery.attention.filter(entry => entry.itemId === itemId).at(-1);

    if (!hasProgress && !saveQueued && !change && status !== "storage_error") return null;
    if (status === "guest") return <p className="mb-5 text-sm text-muted-foreground" role="status">{saveQueued ? "Saving…" : "Progress saved on this device"}</p>;

    const label = status === "storage_error" ? "Needs attention"
        : status === "needs_review" ? "Needs review"
            : status === "unavailable" ? (saveQueued ? "Not saved" : "Last known progress")
                : saveQueued ? "Saving…"
                    : status === "pending" ? "Pending sync" : "Saved";

    return <div className="mb-5 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-foreground">{label}</span>
            {status === "unavailable" && hydrationIssue?.kind !== "rate_limited" && <button type="button" className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-2 hover:text-foreground" onClick={retryHydration}>Refresh library</button>}
            {status === "storage_error" && (retrySave
                ? <button type="button" className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-2 hover:text-foreground" onClick={retrySave}>Retry save</button>
                : <Link className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-2 hover:text-foreground" href="/settings">Open Library sync</Link>)}
            {status === "needs_review" && change && <button type="button" className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-2 hover:text-foreground" onClick={() => setReviewOpen(open => !open)}>{reviewOpen ? "Hide review" : "Review change"}</button>}
        </div>
        {status === "unavailable" && <p className="mt-1 text-muted-foreground">{saveQueued ? "Keep this tab open until your library can be checked." : "This device has a progress copy, but the current library could not be checked."}{hydrationIssue?.kind === "rate_limited" && hydrationIssue.retryAt ? ` Sync will retry after ${new Date(hydrationIssue.retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` : ""}</p>}
        {status === "storage_error" && <p className="mt-1 text-muted-foreground">{retrySave ? "Progress could not be saved. Check browser storage and try again." : "This device could not safely keep a change. Review Library sync in Settings."}</p>}
        {status === "pending" && !saveQueued && <p className="mt-1 text-muted-foreground">Your change is on this device while it syncs.</p>}
        {status === "needs_review" && reviewOpen && change && <div className="mt-3 space-y-2 border-t border-border pt-3">
            <p className="text-muted-foreground">Your device: {change.isBookmarked ? "in My List" : "not in My List"}; {change.localHasProgress ? `${change.localCompleted} sections complete${change.localIsCompleted ? " (item complete)" : ""}` : "no reading progress"}.</p>
            {change.canReapply && <p className="text-muted-foreground">Library at last check: {change.serverIsBookmarked ? "in My List" : "not in My List"}; {change.serverHasProgress ? `${change.serverCompleted} sections complete${change.serverIsCompleted ? " (item complete)" : ""}` : "no reading progress"}.</p>}
            <p className="text-muted-foreground">Review both versions before applying your device’s change. This can restore progress or a bookmark removed elsewhere.</p>
            <button type="button" disabled={!change.canReapply || applying} className="rounded-lg border border-border px-3 py-2 font-medium text-foreground hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => {
                setApplying(true);
                void reapplyIntent(change.id).finally(() => setApplying(false));
            }}>Apply device progress</button>
            {!change.canReapply && <p className="text-muted-foreground">Refresh your library to compare the current version.</p>}
        </div>}
    </div>;
}
