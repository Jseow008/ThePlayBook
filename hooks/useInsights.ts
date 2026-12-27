"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { InsightSchema, type Insight, type SaveInsight } from "@/lib/ai-insights";

const changed = "netflux:insights-changed";
const endpoint = "/api/library/insights";
const empty: Insight[] = [];
const keys = InsightSchema.pick({ id: true, reply_key: true }).array();
type ReplyIds = z.infer<typeof keys>;
export function accountForChat(ownerKey: string) {
    try {
        const owner = JSON.parse(ownerKey);
        return Array.isArray(owner) && typeof owner[0] === "string" ? owner[0] : "";
    } catch { return ""; }
}

export async function changeInsight(account: string, method: "POST" | "PATCH" | "DELETE",
    body: SaveInsight | { id: string; version: number; note?: string }) {
    const res = await fetch(endpoint, {
        method, headers: { "Content-Type": "application/json", "x-insight-owner": account },
        body: JSON.stringify(body), cache: "no-store",
    });
    if (!res.ok) throw new Error(res.status === 409 ? "The source or saved reply changed. Refresh and try again."
        : res.status === 429 ? "Too many changes. Try again in a minute." : "Could not save this change. Try again.");
    const json = await res.json();
    if ("id" in body && json.data?.id !== body.id) throw new Error("Could not confirm this change. Check the saved reply.");
    const saved = method === "POST" ? { row: InsightSchema.parse(json.data), created: json.created === true } : null;
    window.dispatchEvent(new CustomEvent(changed, { detail: { method, id: json.data.id } }));
    return saved;
}

export interface InsightFilter {
    content?: string;
    segment?: string;
    id?: string;
    q?: string;
    direction?: "newest" | "oldest";
    kind?: Insight["source"]["kind"];
    view?: "count" | "keys";
    start?: string;
    end?: string;
}

// Data is never stored in the offline library cache. A changed account or filter
// hides old rows synchronously, even if a request for them is still in flight.
export function useInsights(account: string | undefined, filter: InsightFilter, generation = 0, mode?: "editable") {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value) params.set(key, value);
    const search = params.toString();
    const scope = JSON.stringify([account, generation, search]);
    const [refresh, reload] = useState(0);
    const [page, setPage] = useState({ scope, index: 0 });
    const index = page.scope === scope ? page.index : 0;
    const key = JSON.stringify([scope, index]);
    const [result, setResult] = useState<{ key: string; rows: Insight[]; count: number; ids?: ReplyIds; failed?: boolean }>();
    useEffect(() => {
        if (!account) return;
        const controller = new AbortController();
        const { signal } = controller;
        const invalidate = (event: Event) => {
            // Do not resurrect a confirmed deletion if its follow-up GET fails.
            if (mode === "editable" && event instanceof CustomEvent && event.detail?.method === "DELETE") {
                setResult(prev => prev?.key === key
                    ? { ...prev, rows: prev.rows.filter(row => row.id !== event.detail.id) } : prev);
            }
            reload(n => n + 1);
        };
        window.addEventListener(changed, invalidate);
        window.addEventListener("focus", invalidate);
        void (async () => {
            let transient = true;
            try {
                const res = await fetch(`${endpoint}?${search}&offset=${index * 24}`, {
                    headers: { "x-insight-owner": account }, signal, cache: "no-store",
                });
                transient = res.status >= 500 || res.status === 429;
                if (!res.ok) throw new Error();
                const json = await res.json();
                const rows = InsightSchema.array().parse(json.data);
                if (signal.aborted) return;
                if (!rows.length && index) setPage({ scope, index: index - 1 });
                else setResult({ key, rows, count: json.count, ids: keys.parse(json.keys ?? []) });
            } catch {
                if (signal.aborted) return;
                // Only an editable list may retain its last page during a temporary outage.
                // Authorization errors, changed identities and malformed responses fail closed.
                setResult(prev => mode === "editable" && transient && prev?.key === key
                    ? { ...prev, failed: true } : { key, rows: [], count: 0, failed: true });
            }
        })();
        return () => {
            controller.abort();
            window.removeEventListener(changed, invalidate);
            window.removeEventListener("focus", invalidate);
        };
    }, [key, scope, account, search, index, refresh, mode]);
    const current = account && result?.key === key ? result : null;
    return {
        rows: current?.rows ?? empty, ids: current?.ids, count: current?.count ?? 0, loading: !!account && !current,
        failed: !!current?.failed, retry: () => reload(n => n + 1),
        prev: index ? () => setPage({ scope, index: index - 1 }) : undefined,
        next: (index + 1) * 24 < (current?.count ?? 0) ? () => setPage({ scope, index: index + 1 }) : undefined,
    };
}
export type InsightsPage = ReturnType<typeof useInsights>;
