"use client";

import { useState } from "react";
import { buildCanonicalReadPath } from "@/lib/content-paths";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { EvidenceCitations } from "@/components/evidence/EvidenceCitations";
import { changeInsight, type InsightsPage } from "@/hooks/useInsights";
import { insightTitle, type Insight } from "@/lib/ai-insights";
import { createNotesChatScope, serializeNotesChatScope } from "@/lib/notes-chat-scope";

const action = "app-focus inline-flex min-h-11 items-center gap-1 text-xs font-medium text-selection-ink hover:underline";
export function insightHref(item: Insight, discuss: boolean) {
    const s = item.source;
    const params = new URLSearchParams({ insightId: item.id });
    if (s.kind === "library") return "/ask?" + params;
    if (s.kind === "notes") {
        params.set("scope", "notes");
        params.set("notesScope", serializeNotesChatScope(createNotesChatScope(s.scope, s.summary)));
        return "/ask?" + params;
    }
    if (s.kind === "passage") params.set("passage", s.passage.segmentId);
    if (discuss) params.set("discuss", "1");
    return buildCanonicalReadPath(s.contentId, s.title) + "?" + params;
}

export function InsightPaging({ page }: { page: InsightsPage }) {
    if (page.failed) return <div role="alert" className="text-sm">Couldn’t load AI insights. <button className={action} onClick={page.retry}>Try again</button></div>;
    if (page.loading) return <p role="status" className="text-xs text-muted-foreground">Loading AI insights…</p>;
    if (!page.prev && !page.next) return null;
    return <div className="flex flex-wrap gap-4">
        {page.prev && <button className={action} onClick={page.prev}>Previous insights</button>}
        {page.next && <button className={action} onClick={page.next}>Next insights</button>}
    </div>;
}

export function InsightCard({ item, account, onNavigate }: { item: Insight; account: string; onNavigate?: () => void }) {
    const [draft, setDraft] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [editingVersion, setEditingVersion] = useState(item.version);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const s = item.source;
    const write = async (note?: string) => {
        setBusy(true);
        setError(false);
        try {
            await changeInsight(account, note === undefined ? "DELETE" : "PATCH", { id: item.id, version: editingVersion, note });
            setDraft(null);
            setConfirm(false);
        } catch { setError(true); }
        finally { setBusy(false); }
    };
    return <article className="ph-no-capture min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 text-sm [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium text-selection-ink"><Sparkles size={14}/>AI insight</span>
            <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString("en-GB", { dateStyle: "medium" })}</time>
        </div>
        <div>
            <h3 className="font-serif text-lg font-semibold">{insightTitle(s)}</h3>
            <p className="text-xs text-muted-foreground">{"author" in s ? [s.author, s.kind === "passage" ? s.section : "Author discussion"].filter(Boolean).join(" · ")
                : s.kind === "notes" ? s.summary : "Library discussion"}</p>
        </div>
        {s.kind === "passage" && <blockquote className="border-l-2 border-selection-ink pl-3 font-serif text-base">{s.passage.text}</blockquote>}
        <p className="whitespace-pre-wrap font-medium">{item.question}</p>
        <div><p className="mb-1 text-xs text-muted-foreground">AI response</p>
            <p className="whitespace-pre-wrap leading-relaxed">{!expanded && item.answer.length > 500
                ? item.answer.slice(0, 500).trimEnd() + "…" : item.answer}</p>
            {item.answer.length > 500 && <button type="button" className={action} aria-expanded={expanded}
                onClick={() => setExpanded(value => !value)}>{expanded ? "Show less" : "Read full reply"}</button>}
            <EvidenceCitations citations={item.citations}/>
        </div>
        {draft !== null ? <form onSubmit={e => { e.preventDefault(); void write(draft); }}>
            <label>Your note<textarea autoFocus maxLength={2000} rows={3} value={draft} disabled={busy} onChange={e => setDraft(e.target.value)}
                className="app-field app-focus mt-2 block w-full rounded-xl border border-border bg-background p-3 text-base"/></label>
            <div className="flex gap-4"><button className={action} disabled={busy || draft.trim() === item.personal_note}>Save note</button>
                <button type="button" className={action} onClick={() => setDraft(null)} disabled={busy}>Cancel</button></div>
        </form> : item.personal_note && <div className="rounded-xl bg-muted/50 p-3">
            <p className="mb-1 text-xs text-selection-ink">Your note</p><p className="whitespace-pre-wrap">{item.personal_note}</p>
        </div>}
        {error && <p role="alert">Change not saved. Check for updates before retrying.</p>}
        {draft === null && (confirm ? <div>
            <p>Delete this saved reply{item.personal_note && " and your attached note"}?</p>
            <div className="flex gap-5"><button type="button" className={action} disabled={busy} onClick={() => void write()}>Confirm delete</button>
                <button type="button" className={action} disabled={busy} onClick={() => setConfirm(false)}>Cancel</button></div>
        </div> : <div className="flex flex-wrap items-center gap-x-4 border-t border-border">
            {s.kind === "passage" && <Link href={insightHref(item, false)} onClick={onNavigate} className={action}>Open passage <ArrowUpRight size={14}/></Link>}
            <Link href={insightHref(item, true)} onClick={onNavigate} className={action}>Continue discussion</Link>
            <button type="button" className={action} onClick={() => { setEditingVersion(item.version); setDraft(item.personal_note); setError(false); }}>{item.personal_note ? "Edit note" : "Add note"}</button>
            <button type="button" className="app-focus min-h-11 text-xs text-muted-foreground" onClick={() => { setEditingVersion(item.version); setConfirm(true); setError(false); }}>Delete insight</button>
        </div>)}
    </article>;
}
