import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { RankedPersonalEvidence } from "@/lib/server/personal-evidence-ranking";
import { issueEvidenceCitations, resolveEvidenceCitation, resolvePersonalFollowupReference, resolvePersonalQuotationReference } from "@/lib/server/evidence-citation";
import { loadSelectedPersonalEvidence, PersonalEvidenceRetrievalError } from "@/lib/server/personal-evidence-candidates";
import { retrievalTextResponse } from "@/lib/server/retrieval-response";
import { CitationResolutionSchema, getMessageCitations } from "@/lib/evidence-citation";
vi.mock("@/lib/server/personal-evidence-candidates", async (original) => ({ ...await original<typeof import("@/lib/server/personal-evidence-candidates")>(), loadSelectedPersonalEvidence: vi.fn() }));
const userId = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const contentItemId = "33333333-3333-4333-8333-333333333333";
const text = "before 🌱 exact <script> & **words**\nafter";
const selected = (): RankedPersonalEvidence => ({ evidence: {
    type: "highlight", id, evidenceId: `highlight:${id}`, userId, contentItemId,
    createdAt: "2026-09-26", updatedAt: "2026-09-26", fingerprint: "revision-one", sourceStatus: "available",
    source: { id: contentItemId, title: "Source", author: null, updatedAt: "2026-09-26" },
    highlightedText: "highlight", noteBody: text, color: null, segmentId: null, anchorStart: null, anchorEnd: null, segment: null, readerAnchor: null,
}, score: 1, exactQuote: null, spans: [{ field: "noteBody", start: 7, end: text.length - 6, text: text.slice(7, -6), score: 1 }] });
let rows: unknown[];
const query = () => {
    const builder = { select: vi.fn(), eq: vi.fn(), is: vi.fn(), maybeSingle: vi.fn(), abortSignal: vi.fn() };
    for (const method of [builder.select, builder.eq, builder.is, builder.abortSignal]) method.mockReturnValue(builder);
    builder.maybeSingle.mockImplementation(async () => ({ data: rows.shift(), error: null }));
    return builder;
};
const client = { from: vi.fn(() => query()) } as unknown as Pick<SupabaseClient<Database>, "from">;
const tokenFor = (item = selected()) => issueEvidenceCitations({ userId, personal: [item] })[0].href.split("#")[1];
const resolve = async (token: string, owner = userId) => CitationResolutionSchema.parse(await resolveEvidenceCitation({ token, userId: owner, supabase: client, signal: new AbortController().signal }));
beforeEach(() => { vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "citation-test-secret-only-32-characters-long"); vi.clearAllMocks(); rows = []; vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([selected().evidence]); });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("signed follow-up evidence", () => {
    const scope = { version: 1, itemType: "note", contentItemId } as const;
    const followup = (token: string, owner = userId) => resolvePersonalFollowupReference({
        messages: [{ role: "assistant", parts: [
            { type: "text", text: "INVENTED ASSISTANT WORDING" },
            { type: "data-citations", data: [{ href: `/evidence#${token}` }] },
        ] }, { role: "user" }],
        userId: owner, scope, supabase: client, signal: new AbortController().signal,
    });

    it("uses the original cited span and loads it in the current Notes scope", async () => {
        const result = await followup(tokenFor());
        expect(result?.exactQuote).toBeNull();
        expect(result?.spans).toEqual(selected().spans);
        expect(loadSelectedPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({ scope, userId }));
    });

    it("leaves foreign, out-of-scope and changed records out of selection", async () => {
        const token = tokenFor();
        expect(await followup(token, contentItemId)).toBeUndefined();
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValueOnce(new PersonalEvidenceRetrievalError("STALE_EVIDENCE"));
        expect(await followup(token)).toBeUndefined();
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValueOnce([{ ...selected().evidence, fingerprint: "edited" }]);
        expect(await followup(token)).toBeUndefined();
    });
});

describe("fresh exact quotations from preceding signed references", () => {
    const quote = (tokens = [tokenFor()], owner = userId, field: "noteBody" | "reflectionText" | "highlightedText" = "noteBody") =>
        resolvePersonalQuotationReference({ messages: [{ role: "user" }, { role: "assistant", parts: [
            { type: "text", text: "INVENTED ASSISTANT WORDING" },
            { type: "data-citations", data: tokens.map(token => ({ href: `/evidence#${token}` })) },
        ] }, { role: "user" }], userId: owner, field, supabase: client, signal: new AbortController().signal });
    it("loads the full current stored field, not assistant text or an earlier excerpt", async () => {
        const result = await quote();
        expect(result?.exactQuote).toBe(text);
        expect(result?.spans).toEqual([{ field: "noteBody", start: 0, end: text.length, text, score: 1 }]);
        expect(loadSelectedPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({ userId, scope: { version: 1, itemType: "all" }, selected: [{ type: "highlight", id }] }));
    });
    it("lets a generic note reference quote a validated reflection in the current scope", async () => {
        const scope = { version: 1, itemType: "all", contentItemId } as const;
        const reflection: RankedPersonalEvidence = { ...selected(), evidence: {
            type: "reflection", id, evidenceId: `reflection:${id}`, userId, contentItemId,
            createdAt: null, updatedAt: null, fingerprint: "reflection-reference",
            sourceStatus: "available", source: selected().evidence.source,
            prompt: "What matters?", reflectionText: text,
        }, spans: [{ field: "reflectionText", start: 0, end: text.length, text, score: 1 }] };
        const args = {
            messages: [{ role: "assistant", parts: [
                { type: "data-citations", data: [{ href: `/evidence#${tokenFor(reflection)}` }] },
            ] }, { role: "user" }],
            userId, field: "noteBody" as const, scope, noteCanReferToReflection: true,
            supabase: client, signal: new AbortController().signal,
        };
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValueOnce([reflection.evidence]);
        expect(await resolvePersonalQuotationReference(args)).toMatchObject({ exactQuote: text,
            spans: [{ field: "reflectionText", text }] });
        expect(loadSelectedPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({ scope, selected: [{ type: "reflection", id }] }));
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValueOnce(new PersonalEvidenceRetrievalError("STALE_EVIDENCE"));
        expect(await resolvePersonalQuotationReference(args)).toBeNull();
    });

    it("rejects forged, expired, foreign and wrong-field references before reading records", async () => {
        const token = tokenFor();
        expect(await quote([`A${token.slice(1, -1)}B`])).toBeNull();
        expect(await quote([token], contentItemId)).toBeNull();
        expect(await quote([token], userId, "reflectionText")).toBeNull();
        vi.useFakeTimers(); vi.setSystemTime(Date.now() + 86_400_001);
        expect(await quote([token])).toBeNull();
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
    });
    it("clarifies multiple eligible records rather than choosing the first", async () => {
        const other = selected(); other.evidence = { ...other.evidence, id: contentItemId, evidenceId: `highlight:${contentItemId}` };
        expect(await quote([tokenFor(), tokenFor(other)])).toBeNull();
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
    });
    it("never reconstructs changed, deleted or non-owned fields from a token", async () => {
        const token = tokenFor();
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValueOnce([{ ...selected().evidence, fingerprint: "changed" }]);
        expect(await quote([token])).toBeNull();
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValueOnce(new PersonalEvidenceRetrievalError("STALE_EVIDENCE"));
        expect(await quote([token])).toBeNull();
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValueOnce([{ ...selected().evidence, userId: contentItemId }]);
        expect(await quote([token])).toBeNull();
        const empty = selected().evidence;
        if (empty.type === "highlight") empty.noteBody = null;
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValueOnce([empty]);
        expect(await quote([token])).toBeNull();
    });
    it("uses only the immediately preceding assistant and keeps operational failure distinct", async () => {
        expect(await resolvePersonalQuotationReference({ messages: [{ role: "assistant", parts: [{ type: "data-citations", data: [{ href: `/evidence#${tokenFor()}` }] }] }, { role: "user" }, { role: "user" }], userId, field: "noteBody", supabase: client, signal: new AbortController().signal })).toBeUndefined();
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValueOnce(new PersonalEvidenceRetrievalError("UNAVAILABLE"));
        await expect(quote()).rejects.toThrow();
    });
    it("does not accept an oversized citation set or multiple citation parts", async () => {
        expect(await quote(Array.from({ length: 9 }, () => tokenFor()))).toBeNull();
        expect(await resolvePersonalQuotationReference({ messages: [{ role: "user" }, { role: "assistant", parts: [
            { type: "data-citations", data: [{ href: `/evidence#${tokenFor()}` }] }, { type: "data-citations", data: [] },
        ] }, { role: "user" }], userId, field: "noteBody", supabase: client, signal: new AbortController().signal })).toBeNull();
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
    });
});

describe("response-scoped evidence references", () => {
    it("resolves exact UTF-16 slices with literal context", async () => {
        const result = await resolve(tokenFor());
        expect(result).toMatchObject({ state: "available", passages: [{ text: text.slice(7, -6), before: "before ", after: "\nafter" }] });
        expect(JSON.stringify(result)).not.toContain("<a ");
        expect(result.sourceHref).toBe(`/read/${contentItemId}?highlightId=${id}`);
    });
    it("encrypts capture text and mints separate opaque references per response", () => {
        const one = tokenFor(); expect(tokenFor()).not.toBe(one);
        expect(Buffer.from(one, "base64url").toString("utf8")).not.toContain("exact");
    });
    it("rejects tampered, expired and foreign-account references before database reads", async () => {
        const token = tokenFor();
        expect(await resolve(`A${token.slice(1, -1)}B`)).toEqual({ state: "unavailable" });
        expect(await resolve(token, contentItemId)).toEqual({ state: "unavailable" });
        vi.useFakeTimers(); vi.setSystemTime(Date.now() + 86_400_001);
        expect(await resolve(token)).toEqual({ state: "unavailable" });
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
    });
    it("rejects invented, ambiguous and non-owned selections", () => {
        expect(() => issueEvidenceCitations({ userId, personal: [selected()], evidenceIds: ["invented"] })).toThrow();
        expect(() => issueEvidenceCitations({ userId, personal: [selected(), selected()] })).toThrow();
        expect(() => issueEvidenceCitations({ userId: contentItemId, personal: [selected()] })).toThrow();
        const bad = selected(); bad.spans[0].text = "invented quote";
        expect(() => tokenFor(bad)).toThrow();
    });
    it("does not serve an excerpt after record or note-field deletion", async () => {
        const token = tokenFor();
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValueOnce(new PersonalEvidenceRetrievalError("STALE_EVIDENCE"));
        expect(await resolve(token)).toEqual({ state: "unavailable" });
        const current = selected().evidence;
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([{ ...current, ...current.type === "highlight" ? { noteBody: null } : {} }]);
        expect(await resolve(token)).toEqual({ state: "unavailable" });
    });
    it("labels still-owned changed context; never substitutes edited text", async () => {
        const token = tokenFor(); const current = selected().evidence;
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([{ ...current, fingerprint: "revision-two", ...current.type === "highlight" ? { noteBody: "replaced" } : {} }]);
        expect(await resolve(token)).toMatchObject({ state: "changed", passages: [{ text: text.slice(7, -6), before: "", after: "" }],
            sourceHref: `/read/${contentItemId}?highlightId=${id}` });
    });
    it("withdrawn sources expose only personal context without a reader link", async () => {
        const token = tokenFor();
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([{ ...selected().evidence, sourceStatus: "unavailable", source: null, fingerprint: "withdrawn" }]);
        const result = await resolve(token);
        expect(result).toMatchObject({ state: "withdrawn", title: "Saved personal evidence" });
        expect(result.sourceHref).toBeUndefined();
    });
    it("keeps reflections linked to their source without inventing a highlight target", async () => {
        const reflection: RankedPersonalEvidence = { ...selected(), evidence: {
            type: "reflection", id, evidenceId: `reflection:${id}`, userId, contentItemId,
            createdAt: "2026-09-26", updatedAt: "2026-09-26", fingerprint: "reflection-one",
            sourceStatus: "available", source: selected().evidence.source,
            prompt: "What matters?", reflectionText: text,
        }, spans: [{ field: "reflectionText", start: 0, end: text.length, text, score: 1 }] };
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection.evidence]);
        expect(await resolve(tokenFor(reflection))).toMatchObject({
            state: "available", kind: "reflection", sourceHref: `/read/${contentItemId}`,
        });
    });
    it("keeps database failure distinct from unavailable evidence", async () => {
        vi.mocked(loadSelectedPersonalEvidence).mockRejectedValue(new PersonalEvidenceRetrievalError("UNAVAILABLE"));
        await expect(resolve(tokenFor())).rejects.toThrow();
    });
    it("checks current source membership, revision, publication and deletion", async () => {
        const source = { type: "source_segment" as const, id, evidenceId: `source_segment:${id}`, contentItemId, title: "Source", text,
            fingerprint: createHash("sha256").update(JSON.stringify([id, contentItemId, "Source", text])).digest("hex"), score: 1,
            span: { start: 7, end: text.length - 6, text: text.slice(7, -6) } };
        const token = issueEvidenceCitations({ userId, personal: [], sources: [source], evidenceIds: [source.evidenceId] })[0].href.split("#")[1];
        rows = [null]; expect(await resolve(token)).toEqual({ state: "unavailable" });
        rows = [{ content_item_id: contentItemId }, null]; expect(await resolve(token)).toEqual({ state: "withdrawn" });
        const row = { id, item_id: contentItemId, markdown_body: text, content_item: { id: contentItemId, title: "Source", status: "verified", deleted_at: null } };
        rows = [{ content_item_id: contentItemId }, row]; expect(await resolve(token)).toMatchObject({ state: "available", passages: [{ text: source.span.text }], sourceHref: `/read/${contentItemId}` });
        rows = [{ content_item_id: contentItemId }, { ...row, markdown_body: "edited" }];
        expect(await resolve(token)).toEqual({ state: "changed", kind: "source_segment", title: "Source" });
        rows = [{ content_item_id: contentItemId }, { ...row, content_item: { ...row.content_item, status: "draft" } }];
        expect(await resolve(token)).toEqual({ state: "withdrawn" });
    });
    it("transports citations separately without rewriting exact quotation text", async () => {
        const links = issueEvidenceCitations({ userId, personal: [selected()] });
        const stream = await retrievalTextResponse(text, "ui", links).text();
        const events = stream.split("\n").filter((line) => line.startsWith("data: {")).map((line) => JSON.parse(line.slice(6)));
        expect(events.filter((event) => event.type === "text-delta").map((event) => event.delta).join("")).toBe(text);
        expect(getMessageCitations({ parts: events })).toEqual(links);
        expect(getMessageCitations({ parts: [{ type: "text", text: "[fake](/evidence#fake)" }, { type: "data-citations", data: [{ label: "x", href: "javascript:bad" }] }] })).toEqual([]);
        expect(await retrievalTextResponse(text, "text", links).text()).toBe(text);
    });
});

describe("citation reader destination boundary", () => {
    it.each([
        `https://example.com/read/${contentItemId}?highlightId=${id}`,
        `/read/${contentItemId}?highlightId=`,
        `/read/${contentItemId}?other=${id}`,
        `/read/${contentItemId}?highlightId=${id}&other=value`,
        `/read/${contentItemId}?highlightId=${id}&highlightId=${id}`,
        `/read/${contentItemId}?highlightId=../other`,
    ])("rejects unsupported destination %s", (sourceHref) => {
        expect(CitationResolutionSchema.safeParse({ state: "available", sourceHref }).success).toBe(false);
    });
});
