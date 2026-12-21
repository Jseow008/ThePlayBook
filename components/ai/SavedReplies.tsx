"use client";

import { useState } from "react";
import { Bookmark, ChevronRight } from "lucide-react";
import type { Insight } from "@/lib/ai-insights";
import { InsightPaging } from "./InsightCards";
import type { InsightsPage } from "@/hooks/useInsights";

type Reference = Pick<Insight, "id" | "question" | "answer">;
const action = "app-focus inline-flex min-h-11 items-center gap-1.5 rounded-xl text-sm font-medium text-selection-ink";

export function SavedReplies({ page, rows, selected, initial, onUse, busy, hasMessages, open, setOpen }: {
    page: InsightsPage; rows: Insight[]; selected?: Reference; initial?: Insight;
    open: boolean; setOpen: (value: boolean) => void;
    onUse: (value?: Reference) => void; busy: boolean; hasMessages: boolean;
}) {
    const [pick, setPick] = useState(initial?.id);
    const item = rows.find(r => r.id === pick) ?? (initial?.id === pick ? initial : undefined);
    const close = () => { setOpen(false); setPick(undefined); };
    if (selected) return <div className="ph-no-capture rounded-xl border border-selection-ink/40 bg-muted/50 p-3 text-sm wrap-anywhere">
        <details><summary className="cursor-pointer text-selection-ink">Using one saved reply</summary>
            <p className="mt-2 font-medium">{selected.question}</p><p className="mt-1 whitespace-pre-wrap">{selected.answer}</p>
        </details>
        <button type="button" className={action} disabled={busy} onClick={() => { close(); onUse(); }}>Remove from chat</button>
    </div>;
    if (page.failed) return <InsightPaging page={page}/>;
    if (!rows.length && !item && !page.prev && !page.next) return null;
    return <div className="ph-no-capture space-y-2 text-sm wrap-anywhere">
        {!open ? <button type="button" onClick={() => setOpen(true)} className={action + " w-full justify-between border border-selection-ink/30 bg-muted/50 px-3"}>
            <Bookmark size={16}/>{page.count === 1 ? "1 saved insight" : page.count + " saved insights"}<ChevronRight size={16}/>
        </button> : <div className="space-y-2 rounded-xl border border-border bg-card p-3">
            {item ? <>
                <button type="button" onClick={() => setPick(undefined)} className={action}>Saved insights</button>
                <p className="font-semibold">{item.question}</p>
                <p className="whitespace-pre-wrap">{item.answer}</p>
                <p className="text-xs text-muted-foreground">{hasMessages ? "Start a new chat with just this exchange. Your draft will carry over." : "Include this question and reply with your next message."} Your personal note stays private.</p>
                <button type="button" disabled={busy} className="app-focus min-h-11 w-full rounded-xl bg-primary px-3 font-medium text-primary-foreground"
                    onClick={() => { onUse({ id: item.id, question: item.question, answer: item.answer }); close(); }}>Continue with this reply</button>
            </> : <>
                <p className="font-medium">Saved insights</p>
                {rows.map(row => <button key={row.id} type="button" onClick={() => setPick(row.id)}
                    className="app-focus flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-muted/70 p-3 text-left">
                    {row.question}<ChevronRight className="shrink-0" size={16}/>
                </button>)}
                <InsightPaging page={page}/>
            </>}
            <button type="button" className={action} onClick={close}>{hasMessages ? "Back to chat" : "Ask a new question"}</button>
        </div>}
    </div>;
}
