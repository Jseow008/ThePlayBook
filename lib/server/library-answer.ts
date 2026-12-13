import "server-only";
import type { RankedPersonalEvidence } from "./personal-evidence-ranking";
import type { LibrarySourceEvidence } from "./library-evidence";
import { getRelation, type LibraryItemRow } from "./library-snapshot";

function words(text: string) {
    return " " + (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ") + " ";
}

/** Resolve explicit saved titles and credits, never an inferred speaker or a partial name. */
export function namedLibraryItems(question: string, rows: LibraryItemRow[]) {
    const query = words(question);
    return rows.flatMap(row => {
        const item = getRelation(row.content_item);
        if (!item) return [];
        const named = [item.title, item.author].some(value => value && words(value).trim().includes(" ") && query.includes(words(value)));
        return named ? [row.content_id] : [];
    });
}

function requestedFields(question: string) {
    const fields = new Set<string>();
    if (/\b(?:notes?|i (?:wrote|noted|jotted down|jot down|write))\b/i.test(question)) fields.add("noteBody");
    if (/\b(?:highlights?|i highlight(?:ed)?)\b/i.test(question)) fields.add("highlightedText");
    if (/\b(?:reflections?|i reflect(?:ed)?)\b/i.test(question)) fields.add("reflectionText");
    return fields;
}

/** A note and its highlight share one ID. Scope the spans delivered to the answer separately. */
export function libraryCandidates(question: string, personal: RankedPersonalEvidence[], sources: LibrarySourceEvidence[], named: string[]) {
    const current = question.split("\n").at(-1) ?? question;
    const explicit = requestedFields(current);
    const fields = explicit.size ? explicit : requestedFields(question);
    const scoped = fields.size === 0 ? personal : personal.flatMap(item => {
        const spans = item.spans.filter(span => fields.has(span.field));
        return spans.length ? [{ ...item, spans }] : [];
    });
    const mixed = /\b(?:editorial|passages?|authors?|original(?: text| source)?|source (?:text|says?|advice|guidance)|(?:with|to|and) (?:the )?(?:book|source|podcast|video)|books? (?:says?|argues?)|versus|vs\.?|compared? (?:to|with))\b/i.test(question);
    const editorial = !fields.size || mixed || (named.length && /\b(?:compare|contrast|says?|argues?|disagree|agrees?)\b/i.test(question));
    // A single recognized title can also be a topic (e.g. deep work). It must
    // never erase other works, particularly when the second name is incomplete.
    const lookup = /\b(?:where (?:did|have|do) i (?:read|see|hear|learn)|which (?:books?|sources?|titles?|podcasts?|videos?|authors?)\b|what (?:book|podcast|source|author)\b)/i.test(question);
    const restrict = named.length >= 2 && !mixed && !/\b(?:other|else|across|elsewhere)\b/i.test(question);
    const asksPersonal = /\b(?:personal (?:[\w-]+ ){0,2}(?:experiences?|observations?|adaptations?|records?|misreadings?|examples?|thoughts?|insights?|comments?|takeaways?|practice|context)|my own|i recorded)\b/i.test(question);
    return {
        personal: !fields.size && !asksPersonal && (named.length || lookup) ? [] : scoped,
        // Mixed questions need the full authorized record for attribution.
        // Only requested fields can be materialized from the selected IDs.
        ...(fields.size && editorial ? { selectionPersonal: personal } : {}),
        sources: !editorial ? [] : restrict ? sources.filter(source => named.includes(source.contentItemId)) : sources,
    };
}

export function sourceCredit(source: LibrarySourceEvidence) {
    return source.author ? `${source.title} (${source.author})` : source.title;
}

/** Give each work a place before adding more passages from an already represented title. */
export function interleaveWorks(ids: string[], sources: LibrarySourceEvidence[], question: string) {
    // A single personal priority needs a focused recommendation. Use the
    // selector's strongest support, keeping broader reviews and lists intact.
    const priority = /\b(?:what should i (?:work on|focus on|prioriti[sz]e|try)(?: next)?|one (?:priority|next step|change))\b/i.test(question);
    if (!sources.length && priority && !/\b(?:all|and|or|each|every|compare|list|several|options)\b/i.test(question)) {
        return ids.slice(0, 2);
    }
    const seen = new Set<string>();
    const first: string[] = [], rest: string[] = [];
    for (const id of ids) {
        const work = sources.find(source => source.evidenceId === id)?.contentItemId;
        (work && seen.has(work) ? rest : first).push(id);
        if (work) seen.add(work);
    }
    // For a location lookup, the strongest selected passage for each title
    // suffices. Preserve all facets for mixed, multi-part and quotation requests.
    if (/^where (?:did|do|have) i (?:read|hear|learn|see) about /i.test(question)
        && !/\b(?:and|or|all|every|each|compare|contrast)\b/i.test(question)) return first;
    return [...first, ...rest];
}

/** For a short record lookup, use the complete stored wording rather than
 * paraphrasing an already concise statement. Analysis still goes through Luna. */
export function shortRecordReply(question: string, items: RankedPersonalEvidence[], ids: string[]) {
    if (ids.length !== 1 || !/^what (?:[\p{L}-]+ )?(?:did|does|do) (?:that|this|the same) (?:note|reflection|highlight) (?:say|suggest|mention|describe|record|recommend)[?.!]*$/iu.test(question)) return;
    const item = items.find(entry => entry.evidence.evidenceId === ids[0]);
    if (!item || item.spans.length !== 1) return;
    const { field, text, start } = item.spans[0];
    const record = item.evidence;
    const stored = record.type === "reflection" ? record.reflectionText
        : field === "noteBody" ? record.noteBody : record.highlightedText;
    if (start || text !== stored || text.length > 200) return;
    const label = field === "noteBody" ? "Your note" : field === "reflectionText" ? "Your reflection" : "Your highlight";
    return label + " reads “" + text + "”";
}

/** A bare continuation introduces no new search terms. Use the previous
 * user topic for evidence ranking and selection, never the assistant's prose.
 * Retain the complete contextual request for the answer itself. */
export function continuationTopic(current: string, contextual: string) {
    if (!/^(?:go on|tell me more|expand|elaborate)(?: on (?:that|this|it))?[.!?]*$/i.test(current.trim())) return;
    const turns = contextual.split("\n");
    if (turns.length === 2 && turns[1] === current && turns[0].trim()) return turns[0];
}

export function sharedSubjects(question: string) {
    return /^(?:did|do|were|are) ([^?\n]+?) and ([^?\n]+?) both \p{L}/iu.exec(question);
}

/** Keep the explanation when the model leads with a categorical answer
 * but then explicitly says the shared claim is unverified. */
export function qualifySharedAnswer(question: string, answer: string | null) {
    if (!answer || !sharedSubjects(question)
        || !/\b(?:not (?:established|known|stated|specified|recorded|documented|confirmed|supported)|unknown|unclear|cannot (?:tell|determine|confirm)|says? nothing about|no evidence|does(?: not|n['’]t) (?:say|establish|mention|show|confirm))\b/i.test(answer)) return answer;
    return answer.replace(/^(?:yes|no)[.!]\s+(?=\S)/i, "");
}
