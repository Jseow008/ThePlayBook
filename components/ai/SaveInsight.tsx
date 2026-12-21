"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { z } from "zod";
import { BookmarkPlus, Check } from "lucide-react";
import { accountForChat, changeInsight, useInsights } from "@/hooks/useInsights";
import type { InsightSource, Insight } from "@/lib/ai-insights";
import type { CitationLink } from "@/lib/evidence-citation";

interface Turn { id: string; role: string; content: string; citations?: CitationLink[] }
interface Props {
    ownerKey: string;
    source: InsightSource;
    message: Turn;
    question?: Turn;
    known?: Pick<Insight, "id">;
}

export const replyKey = (question: Turn, reply: Turn) => JSON.stringify([question.id, reply.id]);

// Restore the saved state for recent Library and Notes turns without downloading
// any other conversation text. Older saves are still deduplicated on the server.
export function useSavedReplies(ownerKey: string, kind: "library" | "notes", enabled: boolean) {
    const account = accountForChat(ownerKey);
    const page = useInsights(enabled && z.guid().safeParse(account).success ? account : undefined, { view: "keys", kind });
    return (question: Turn | undefined, message: Turn) => question
        ? page.ids?.find(row => row.reply_key === replyKey(question, message)) : undefined;
}

export function SaveInsight({ ownerKey, source, message, question, known }: Props) {
    const account = accountForChat(ownerKey);
    const [saved, setSaved] = useState<{ row: Insight; created: boolean } | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        const update = (e: Event) => {
            const { id, method } = (e as CustomEvent).detail;
            setSaved(s => !s || s.row.id !== id ? s : method === "DELETE" ? null : { ...s, created: false });
        };
        window.addEventListener("netflux:insights-changed", update);
        return () => window.removeEventListener("netflux:insights-changed", update);
    }, []);
    if (!account || !question || question.role !== "user" || !question.content.trim()
        || message.role !== "assistant" || !message.content.trim()) return null;
    const row = saved?.row ?? known;
    const save = async () => {
        setError("");
        setBusy(true);
        try {
            if (saved?.created) {
                await changeInsight(account, "DELETE", { id: saved.row.id, version: saved.row.version });
                setSaved(null);
            } else {
                setSaved(await changeInsight(account, "POST", {
                    source, question: question.content, answer: message.content, citations: message.citations ?? [],
                    reply_key: replyKey(question, message),
                }));
            }
        } catch (e) { setError(e instanceof Error ? e.message : "Could not save. Try again."); }
        finally { setBusy(false); }
    };
    return <div className="ph-no-capture ml-10 flex flex-wrap items-center gap-x-3 text-xs text-selection-ink">
        {row ? <>
            <span role="status" className="inline-flex items-center gap-1"><Check size={14}/>Saved to Notes</span>
            {saved?.created && <button type="button" disabled={busy} onClick={save} className="app-focus min-h-10 underline">Undo</button>}
            <Link className="app-focus inline-flex min-h-10 items-center underline" href={`/notes?type=insight&insightId=${row.id}`}>View in Notes</Link>
        </> : <button type="button" onClick={save} disabled={busy}
            className="app-focus inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border px-3 font-medium hover:bg-muted">
            <BookmarkPlus size={15}/>{busy ? "Saving…" : "Save to Notes"}
        </button>}
        {error && <p className="w-full text-foreground" role="alert">{error}</p>}
    </div>;
}
