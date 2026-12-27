// Only the user's unfinished note belongs here. The reply itself must always
// come from the owner-checked insights endpoint before a draft can be restored.
import { z } from "zod";

const schema = z.object({
    account: z.string().min(1), id: z.guid(), version: z.number().int().positive(),
    text: z.string().max(2000), revision: z.uuid(),
});
type Draft = z.infer<typeof schema>;
const prefix = "netflux-insight-draft-v1:";
const key = (account: string, id: string) => prefix + JSON.stringify([account, id]);
const fallback = new Map<string, Draft>();

export function readInsightDraft(account: string, id: string) {
    const name = key(account, id);
    const current = fallback.get(name);
    if (current) return current;
    try {
        const value = sessionStorage.getItem(name);
        if (!value) return null;
        const draft = schema.parse(JSON.parse(value));
        return draft.account === account && draft.id === id ? draft : null;
    } catch { return null; }
}

export function writeInsightDraft(draft: Draft) {
    const name = key(draft.account, draft.id);
    try {
        sessionStorage.setItem(name, JSON.stringify(draft));
        fallback.delete(name);
        return true;
    } catch {
        // A full quota may still permit removing a stale, older copy.
        try { sessionStorage.removeItem(name); } catch { /* Storage unavailable. */ }
        fallback.set(name, draft);
        return false;
    }
}

export function discardInsightDraft(account: string, id: string, revision?: string) {
    // A slow acknowledgement may arrive after the editor has reopened.
    if (revision && readInsightDraft(account, id)?.revision !== revision) return;
    const name = key(account, id);
    fallback.delete(name);
    try { sessionStorage.removeItem(name); } catch { /* Storage unavailable. */ }
}

export function clearInsightDrafts() {
    fallback.clear();
    try {
        for (const name of Object.keys(sessionStorage)) if (name.startsWith(prefix)) sessionStorage.removeItem(name);
    } catch { /* Storage unavailable. */ }
}
