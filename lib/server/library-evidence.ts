import "server-only";
import { interleaveWorks, libraryCandidates, sharedSubjects, sourceCredit } from "./library-answer";
import { PERSONAL_RETRIEVAL_RULES, GROUNDED_ANSWER_FOCUS, exactPersonalQuoteField, personalSelectionCandidates, materializePersonalSelection, type retrievePersonalEvidence } from "@/lib/server/personal-retrieval";
import { getLibraryElapsedTimeSubject } from "@/lib/server/retrieval-generation";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import { rankSourceEvidenceSpans, formatRankedPersonalEvidence, type rankPersonalEvidence } from "@/lib/server/personal-evidence-ranking";

import { PERSONAL_EVIDENCE_SELECTOR_LIMITS, selectPersonalEvidence, type PersonalEvidenceSelectionGenerator } from "@/lib/server/personal-evidence-selector";

export type LibrarySourceEvidence = {
    type: "source_segment";
    evidenceId: string;
    id: string;
    contentItemId: string;
    title: string;
    author?: string | null;
    text: string;
    fingerprint: string;
    score: number;
    span?: { text: string; start: number; end: number };
};

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadLibrarySourceEvidence(options: {
    supabase: Client;
    userId: string;
    queryEmbedding: number[];
    boostCompleted?: boolean;
    signal: AbortSignal;
}): Promise<LibrarySourceEvidence[]> {
    const { userId, queryEmbedding, signal } = options;
    // SSR 0.5 uses the earlier SupabaseClient generic ordering. Narrow the
    // adapter to the two unchanged query methods, preserving generated RPC types.
    const supabase = options.supabase as unknown as Pick<SupabaseClient<Database>, "from" | "rpc">;
    const { data: matches, error } = await supabase.rpc("match_library_segments_gemini", {
        query_embedding: JSON.stringify(queryEmbedding),
        match_threshold: 0.55,
        match_count: 32,
        p_user_id: userId,
        p_boost_completed: options.boostCompleted ?? false,
    }).abortSignal(signal);
    if (error) throw new Error("Source retrieval failed", { cause: error });
    if (!matches?.length) return [];
    const { data: rows, error: rowError } = await supabase.from("segment")
        .select("id, item_id, markdown_body, content_item (id, title, author, status, deleted_at)")
        .in("id", matches.map((match) => match.segment_id)).is("deleted_at", null).abortSignal(signal);
    if (rowError) throw new Error("Source retrieval failed", { cause: rowError });
    signal.throwIfAborted();
    return matches.flatMap((match) => {
        const row = rows?.find((item) => item.id === match.segment_id);
        const source = Array.isArray(row?.content_item) ? row.content_item[0] : row?.content_item;
        if (!row || !source || source.status !== "verified" || source.deleted_at !== null || row.item_id !== match.content_item_id || source.id !== match.content_item_id) return [];
        return [{
            type: "source_segment" as const,
            evidenceId: `source_segment:${row.id}`,
            id: row.id,
            contentItemId: row.item_id,
            title: source.title,
            author: source.author,
            text: row.markdown_body,
            fingerprint: createHash("sha256").update(JSON.stringify([row.id, row.item_id, source.title, row.markdown_body])).digest("hex"),
            score: match.similarity,
        }];
    });
}

/** Rank within each already-authorized editorial passage; never take an arbitrary prefix. */
export async function rankLibrarySourceSpans(options: {
    sources: LibrarySourceEvidence[];
    userId: string;
    queryEmbedding: number[];
    signal: AbortSignal;
}) {
    const { spans } = await rankSourceEvidenceSpans({
        sources: options.sources,
        ownerId: options.userId,
        queryEmbedding: options.queryEmbedding,
        apiKey: process.env.GEMINI_API_KEY,
        signal: options.signal,
    });
    return options.sources.flatMap((source) => {
        const span = spans.find((item) => item.id === source.id);
        return span ? [{ ...source, span: { text: span.text, start: span.start, end: span.end } }] : [];
    });
}

// The storage row for a note is a highlight. Label the supplied evidence
// by its actual field so the answer does not credit words to the excerpt.
function personalLabel(item: Awaited<ReturnType<typeof rankPersonalEvidence>>["items"][number]) {
    return item.spans.length && item.spans.every(span => span.field === "noteBody") ? "note" : item.evidence.type;
}

export function composeLibraryEvidence(
    personal: Awaited<ReturnType<typeof rankPersonalEvidence>>,
    sources: LibrarySourceEvidence[],
    selectionOrder?: readonly string[],
) {
    const ranked = [
        ...personal.items.map((item) => ({
            evidenceId: item.evidence.evidenceId,
            score: item.score,
            text: `[Personal ${personalLabel(item)}: ${item.evidence.evidenceId}; source: ${item.evidence.source?.title ?? "unavailable"}; source status: ${item.evidence.sourceStatus}]\n`
                + item.spans.map((span) => `${span.field} (stored characters ${span.start}–${span.end}): ${span.text}`).join("\n"),
        })),
        ...sources.filter((item) => item.span).map((item) => ({
            evidenceId: item.evidenceId,
            score: item.score,
            text: `[Editorial source: ${sourceCredit(item)}; ${item.evidenceId}; revision: ${item.fingerprint}; stored characters ${item.span!.start}–${item.span!.end}]\n${item.span!.text}`,
        })),
    ].filter(item => !selectionOrder || selectionOrder.includes(item.evidenceId)).sort((left, right) => selectionOrder
        ? selectionOrder.indexOf(left.evidenceId) - selectionOrder.indexOf(right.evidenceId)
        : right.score - left.score || left.evidenceId.localeCompare(right.evidenceId));
    // Conservative byte ceiling; benchmark records actual provider token counts.
    // Include whole evidence blocks so a personal disagreement is never clipped away.
    let contextText = "";
    const evidenceIds: string[] = [];
    for (const item of ranked) {
        if (evidenceIds.length === 8) break;
        const next = contextText ? `${contextText}\n\n${item.text}` : item.text;
        if (Buffer.byteLength(next, "utf8") > 4_000) continue;
        contextText = next;
        evidenceIds.push(item.evidenceId);
    }
    return { contextText, evidenceIds };
}

/** One semantic decision over all three authorized evidence classes. */
export async function selectLibraryEvidence(options: {
    personal: Awaited<ReturnType<typeof retrievePersonalEvidence>>;
    sources: LibrarySourceEvidence[];
    question: string;
    searchQuestion?: string;
    namedItems?: string[];
    semanticQuestion?: string;
    signal: AbortSignal;
    selectionGenerator?: PersonalEvidenceSelectionGenerator;
    includeFollowups?: boolean;
}) {
    const sourceQuote = Boolean(exactPersonalQuoteField(options.question)) && !options.personal.quoteField;
    const exactQuoteRequest = sourceQuote || Boolean(options.personal.quoteField);
    const eligible = exactQuoteRequest ? { personal: options.personal.items, sources: options.sources }
        : libraryCandidates(options.searchQuestion ?? options.question, options.personal.items, options.sources, options.namedItems ?? []);
    const candidates = [
        ...(sourceQuote ? [] : personalSelectionCandidates(eligible.selectionPersonal ?? eligible.personal)),
        ...(options.personal.quoteField ? [] : eligible.sources.filter((source) => source.span).map((source) => ({
            id: source.evidenceId, type: "source_segment" as const, title: sourceCredit(source),
            fields: [{ name: "sourceText" as const, text: source.span!.text }],
        }))),
    ];
    const shared = exactQuoteRequest ? null : sharedSubjects(options.question);
    const subjects = !exactQuoteRequest
        ? shared
            ?? /^what (?:did|do) ([^?\n]+?) and ([^?\n]+?) (?:agree on|have in common|share)[?.!]*$/iu.exec(options.question)
            ?? /\b(?:benefit|advantage|disadvantage|downside|effect|impact|risk)s? of ([^?\n]+)[?.!]*$/iu.exec(options.question)
            : null;
    const timeSubject = !exactQuoteRequest && getLibraryElapsedTimeSubject(options.question);
    const question = options.semanticQuestion ?? options.question;
    const independentFacets = subjects?.slice(1).map(subject => `What does the saved evidence say about ${subject}?`).join(" ")
        ?? (timeSubject ? `How long did it take ${timeSubject}?` : "");
    // Preserve the original constraints and let one selection call look for
    // partial evidence when a shared predicate or exact quantity is unknown.
    const selectionQuestion = independentFacets && question.length + independentFacets.length < 2_000
        ? `${independentFacets} ${question}` : question;
    const selection = await selectPersonalEvidence({ question: selectionQuestion, candidates,
        exactQuote: exactQuoteRequest, signal: options.signal, generate: options.selectionGenerator, includeFollowups: options.includeFollowups });
    // A direct match for only one side can hide evidence about the other.
    // Word overlap may trigger a second assessment, never admission on its own.
    const ids = [...selection.ids];
    if (shared && independentFacets && ids.length && ids.length < PERSONAL_EVIDENCE_SELECTOR_LIMITS.selectedItems && selectionQuestion !== question) {
        const tokens = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
        const fieldWords = (item: typeof candidates[number]) => item.fields.flatMap(field => tokens(field.text));
        const selected = candidates.filter(item => ids.includes(item.id));
        const covered = new Set(selected.flatMap(item => [...tokens(item.title), ...fieldWords(item)]));
        const missing = shared.slice(1).filter(subject => !covered.has(tokens(subject).at(-1) ?? ""));
        const remaining = candidates.filter(item => item.type === "source_segment" && !ids.includes(item.id));
        // When both subjects are present, a condition such as a duration
        // may still be in a different passage from the same work.
        const works = new Set(eligible.sources.filter(item => ids.includes(item.evidenceId)).map(item => item.contentItemId));
        const conditions = tokens(options.question.split(/\bboth\s+/i).at(-1) ?? "")
            .filter(word => word.length >= 4 && !covered.has(word));
        const extra = missing.length === 1 ? remaining.filter(item => {
            const keywords = tokens(missing[0]).filter(word => word.length >= 3 && word !== "the");
            return [...tokens(item.title), ...fieldWords(item)].some(word => keywords.includes(word));
        }) : remaining.filter(item =>
            eligible.sources.some(source => source.evidenceId === item.id && works.has(source.contentItemId))
            && fieldWords(item).some(word => conditions.includes(word)));
        if (extra.length) {
            const supplemental = await selectPersonalEvidence({
                question: missing.length === 1 ? `What does the saved evidence say about ${missing[0]}?` : independentFacets,
                candidates: extra, signal: options.signal, generate: options.selectionGenerator,
            });
            ids.push(...supplemental.ids.slice(0, PERSONAL_EVIDENCE_SELECTOR_LIMITS.selectedItems - ids.length));
        }
    }
    const personalItems = materializePersonalSelection(eligible.personal, selection.ids, options.personal.quoteField);
    const personal = { ...options.personal, ...formatRankedPersonalEvidence(personalItems), selection };
    const sources = ids.flatMap((id) => eligible.sources.filter((source) => source.evidenceId === id));
    const exactQuote = sourceQuote ? sources[0]?.text ?? null : personal.items.find((item) => item.exactQuote !== null)?.exactQuote ?? null;
    const quoteTooLarge = exactQuote !== null && Buffer.byteLength(exactQuote, "utf8") > 4_000;
    const quotedEvidenceId = sourceQuote ? sources[0]?.evidenceId : personal.items.find((item) => item.exactQuote !== null)?.evidence.evidenceId;
    return { personal, sources, selection, quotedEvidenceId, exactQuote: quoteTooLarge ? null : exactQuote, quoteTooLarge,
        ...composeLibraryEvidence(personal, sources, interleaveWorks(ids, sources, options.question)) };
}

export function buildLibraryEvidencePrompt(metadataContext: string, retrievalContextForPrompt: string, intent: string) {
    return `You are Ask My Library.
Answer only from the evidence below.

Library metadata:
${metadataContext}

Retrieved passages:
${retrievalContextForPrompt}

Intent: ${intent}

Rules:
${PERSONAL_RETRIEVAL_RULES}
- Use metadata for inventory, counts, titles, authors, and reading status.
- Use retrieved passages for themes, comparisons, and content-based reasoning.
- For hybrid questions, combine both. If passages are limited, answer from metadata first and say passage evidence is limited.
- For reading_advisor questions, recommend only from eligible next-read candidates explicitly listed in Library metadata.
- UNDER NO CIRCUMSTANCES recommend a book, article, author, or source that is not explicitly listed in the provided library metadata.
- If there are no good internal-library matches, say so and ask the user whether they want broader discovery outside their library.
- If passage evidence is thin for a reading_advisor question, still make a qualified recommendation from metadata, statuses, authors, and categories instead of repeatedly apologizing.
- Never invent sources, authors, progress, or themes.
- If metadata is empty, say so plainly.
- Keep answers short and structured. Use bullets for lists. Do not write a long essay unless asked.\n\n${GROUNDED_ANSWER_FOCUS}`;
}
