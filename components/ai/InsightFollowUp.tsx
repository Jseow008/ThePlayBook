"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { sameSource, type InsightSource } from "@/lib/ai-insights";
import { accountForChat, useInsights } from "@/hooks/useInsights";

// A Library / Notes answer can span several sources. Bring a selected exchange
// into the editable question only after confirmation, without changing retrieval.
export function InsightFollowUp({ ownerKey, source, draft, change, focus }: {
    ownerKey: string; source: InsightSource; draft: string; change: (text: string) => void; focus: () => void;
}) {
    const id = useSearchParams()?.get("insightId");
    const [dismissed, dismiss] = useState<string>();
    const active = id && dismissed !== id;
    const page = useInsights(active ? accountForChat(ownerKey) : undefined, { id: id || undefined });
    if (!active) return null;
    const item = page.rows[0];
    return <div className="ph-no-capture mb-2 rounded-xl border border-border bg-card p-3 text-sm wrap-anywhere">
        {page.loading ? <span role="status">Opening saved reply…</span>
            : !item || !sameSource(source, item.source) ? <p>This reply is unavailable for the current conversation. Check the source filters.</p>
            : <>
                <details><summary className="cursor-pointer text-selection-ink">Saved reply · {item.question}</summary>
                    <p className="max-h-40 overflow-auto whitespace-pre-wrap">{item.answer}</p></details>
                <button type="button" className="app-focus mr-4 min-h-10 font-medium text-selection-ink"
                    onClick={() => {
                        const excerpt = item.answer.length > 1100 ? item.answer.slice(0, 1100) + "…" : item.answer;
                        change(`My earlier question: ${item.question.slice(0, 500)}\nPrevious AI suggestion (check against original sources): ${excerpt}\n\n${draft}`);
                        dismiss(id);
                        focus();
                    }}>Add to editable question</button>
            </>}
        <button type="button" className="app-focus min-h-10 text-muted-foreground" onClick={() => dismiss(id)}>Dismiss</button>
    </div>;
}
