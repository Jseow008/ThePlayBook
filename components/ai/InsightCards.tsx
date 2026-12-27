"use client";

import { useRef, useState } from "react";
import { buildCanonicalReadPath } from "@/lib/content-paths";
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import { EvidenceCitations } from "@/components/evidence/EvidenceCitations";
import { changeInsight, type InsightsPage } from "@/hooks/useInsights";
import { discardInsightDraft, readInsightDraft, writeInsightDraft } from "@/lib/insight-note-draft";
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

type CardProps = { item: Insight; account: string; onNavigate?: () => void };

export function InsightCard(props: CardProps) {
    return <SavedReply key={JSON.stringify([props.account, props.item.id])} {...props}/>;
}

function SavedReply({ item, account, onNavigate }: CardProps) {
    const [edit, setEdit] = useState(() => readInsightDraft(account, item.id));
    const [durable, setDurable] = useState(true);
    // A PATCH confirms the text but only a fresh GET can supply the next version.
    const [saved, setSaved] = useState<{ version: number; text: string }>();
    const awaitingVersion = saved?.version === item.version;
    const personalNote = awaitingVersion ? saved.text : item.personal_note;
    const [deleteVersion, setDeleteVersion] = useState<number | null>(null);
    const [expanded, setExpanded] = useState(false);
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [error, setError] = useState(false);
    const s = item.source;
    const startEdit = () => {
        setEdit({ account, id: item.id, version: item.version, text: item.personal_note, revision: crypto.randomUUID() });
        setDurable(true);
        setError(false);
    };
    const change = (text: string, version: number) => {
        const next = { account, id: item.id, version, text, revision: crypto.randomUUID() };
        setEdit(next);
        setDurable(writeInsightDraft(next));
    };
    const cancel = () => {
        if (edit) discardInsightDraft(account, item.id, edit.revision);
        setEdit(null);
        setDeleteVersion(null);
        setError(false);
    };
    const write = async () => {
        const version = edit?.version ?? deleteVersion;
        if (pending.current || version === null || !account || edit?.text.trim() === item.personal_note) return;
        pending.current = true;
        setBusy(true);
        setError(false);
        try {
            await changeInsight(account, edit ? "PATCH" : "DELETE", { id: item.id, version, note: edit?.text });
            if (edit) setSaved({ version, text: edit.text.trim() });
            cancel();
        } catch { setError(true); }
        finally { pending.current = false; setBusy(false); }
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
        {edit ? <form onSubmit={e => { e.preventDefault(); void write(); }}>
            <label>Your note<textarea autoFocus maxLength={2000} rows={3} value={edit.text} disabled={busy} onChange={e => change(e.target.value, edit.version)}
                className="app-field app-focus mt-2 block w-full rounded-xl border border-border bg-background p-3 text-base"/></label>
            {!durable && <p role="status">Storage unavailable. Keep this tab open until you save.</p>}
            {edit.version !== item.version && edit.text.trim() !== item.personal_note && <div className="whitespace-pre-wrap">
                <p>The saved note changed. Review the latest version before saving.</p>
                <p>{item.personal_note || "(empty)"}</p>
                <button type="button" disabled={busy} className={action} onClick={() => {
                    change(edit.text, item.version);
                    setError(false);
                }}>Keep my draft for the next save</button>
            </div>}
            <div className="flex gap-4"><button className={action} disabled={busy || edit.text.trim() === item.personal_note}>Save note</button>
                <button type="button" className={action} onClick={cancel} disabled={busy}>Cancel</button></div>
        </form> : personalNote && <div className="rounded-xl bg-muted/50 p-3">
            <p className="mb-1 text-xs text-selection-ink">Your note</p><p className="whitespace-pre-wrap">{personalNote}</p>
        </div>}
        {error && <p role="alert">Change not saved. Check for updates before retrying.</p>}
        {!edit && (deleteVersion !== null ? <div>
            <p>Delete this saved reply{item.personal_note && " and your attached note"}?</p>
            <div className="flex gap-5"><button type="button" className={action} disabled={busy} onClick={() => void write()}>Confirm delete</button>
                <button type="button" className={action} disabled={busy} onClick={cancel}>Cancel</button></div>
        </div> : <div className="flex flex-wrap items-center gap-x-4 border-t border-border">
            {s.kind === "passage" && <Link href={insightHref(item, false)} onClick={onNavigate} className={action}>Open passage <ArrowUpRight size={14}/></Link>}
            <Link href={insightHref(item, true)} onClick={onNavigate} className={action}>Continue discussion</Link>
            <button type="button" className={action} disabled={awaitingVersion} onClick={startEdit}>{personalNote ? "Edit note" : "Add note"}</button>
            <button type="button" className="app-focus min-h-11 text-xs text-muted-foreground" disabled={awaitingVersion} onClick={() => { setDeleteVersion(item.version); setError(false); }}>Delete insight</button>
        </div>)}
    </article>;
}
