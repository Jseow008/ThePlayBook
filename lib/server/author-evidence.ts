import "server-only";
import { selectPersonalEvidence, type PersonalEvidenceSelectionCandidate, type PersonalEvidenceSelectionGenerator } from "./personal-evidence-selector";

export const AUTHOR_UNSUPPORTED_CAUSE = "The source does not state a reason for that, so I cannot establish why.";
export const AUTHOR_UNSUPPORTED_QUESTION = "I can explore the arguments and applications of this source, but the supplied text does not establish an answer to that question.";

const MAX_QUESTION_CHARACTERS = 20_000;
const APPLICATION_QUESTION = /^(?:(?:can|could|would) you (?:please )?(?:explain|show me|tell me) )?how\b[^?\n]*\b(?:apply\b|(?:can|could|would|might|should) (?:you|I|we) use\b)/i;
const REASON_ATTRIBUTION = /^what (?:did ([^?\n]+?) say (?:was|is) the reason|reason did ([^?\n]+?) give) for ([^?\n]+)\?$/i;
const SOURCE_IDEA = /^(what (?:advice|caution|guidance|lesson|warning)) do you (?:give|offer) ((?:about|on) [^?\n]+)\?$/i;
const ELLIPTICAL_REASON = /^what reason did [^?\n]+ give\?$/i;
const FACET_REFERENCE = /\b(?:there|then|that idea|that view|that decision|the same (?:event|decision|view))\b|\b(?:did|does|was|were) (?:he|she|it|they)\b/i;
const QUALIFIED_PREFERENCE = /^(why (?:do|does) [^?\n]+?\b(?:prefer|favou?r)\b [^?\n]+?)(?:,? (?:when|while) (\p{L}+ing\b[^?\n]*))\?$/iu;
const SPECIFIC_SITUATION = /[\p{N}"“”`]|\b(?:the|that|this|these|those|last|first|your|his|her|their)\b/iu;
const SPEECH_ATTRIBUTION = /^(?::\s*\S|\s+(?:said|says|explained|explains|argued|argues|described|describes|noted|notes|stated|states|recalled|recalls|suggested|suggests)\b)/i;

function evidenceQuestionParts(question: string): string[] {
    if (!/["“”`]/.test(question)) {
        const parts = question.split(/(?:\?\s+|,?\s+(?:and|but)\s+)(?=(?:who|what|when|where|why|how|which)\b)/i);
        if (parts.length > 1 && parts.length <= 3) return parts.map(part => part.trim().replace(/\??$/, "?"));
    }
    return [];
}

function facetQuestion(part: string, precedingPart: string | undefined, speakAsAuthor: boolean) {
    const idea = speakAsAuthor ? SOURCE_IDEA.exec(part) : null;
    if (idea) return `${idea[1]} does this work offer ${idea[2]}?`;
    if (!precedingPart) return part;
    const reason = ELLIPTICAL_REASON.test(part) ? REASON_ATTRIBUTION.exec(precedingPart) : null;
    if (reason) return `${part.slice(0, -1)} for ${reason[3]}?`;
    // Supply a reference only when the second question explicitly depends on it.
    return FACET_REFERENCE.test(part) ? `Earlier clause for reference: ${precedingPart}\nCurrent question: ${part}` : part;
}

function quoteQuestion(question: string) {
    return question.replace(/\s+/g, " ").replace(/[\\`*_{}\[\]()<>!~|]/g, "\\$&");
}

function attributedCandidates(contentId: string, title: string, text: string, contributors: readonly string[]) {
    const remarks = new Map<string, string[]>();
    const prose = text.replace(/^(?:## .+|---)$/gm, "");
    for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(prose)) {
        const sentence = segment.trim();
        const name = contributors.find(person => sentence.startsWith(person) && SPEECH_ATTRIBUTION.test(sentence.slice(person.length)));
        if (!name) continue;
        const earlier = remarks.get(name) ?? [];
        earlier.push(sentence);
        remarks.set(name, earlier);
    }
    return Array.from(remarks, ([name, sentences], index) => ({
        name,
        candidate: { id: `source_segment:${contentId}:remark:${index}`, type: "source_segment" as const, title,
            fields: [{ name: "sourceText" as const, text: sentences.join("\n\n") }] },
    })).slice(0, 24);
}

type AuthorEvidenceAnswer = { speakers?: string[]; answerQuestion?: string; limitations?: string[] };

/** Reuse the existing selector and its unchanged relationship/authority rules. */
export async function checkAuthorEvidence(options: {
    contentId: string; title: string; contextText: string; question: string; currentQuestion?: string; speakerName: string | null;
    contributors?: readonly string[];
    signal: AbortSignal; generate?: PersonalEvidenceSelectionGenerator;
}): Promise<string | AuthorEvidenceAnswer | null> {
    const currentQuestion = options.currentQuestion ?? options.question;
    const speakerContext = options.speakerName && /\b(?:you|your|yours|yourself)\b/i.test(options.question)
        ? `Verified catalog speaker: ${JSON.stringify(options.speakerName)}. This identifies the speaker addressed as "you" in this chat.\n\n`
        : "";
    const applicationContext = APPLICATION_QUESTION.test(currentQuestion.trim())
        ? "For an application to a hypothetical situation, check for a specific source principle that directly informs it. Preserve any factual premise and require source evidence for claims about actual people, events or reasons.\n\n"
        : "";
    const contextualQuestion = speakerContext + applicationContext + options.question;
    const topic = options.question.endsWith(currentQuestion) ? options.question.slice(0, -currentQuestion.length) : null;
    const parts = topic === null ? [] : evidenceQuestionParts(currentQuestion);
    const scopes = parts.map((part, index) => (topic ?? "") + facetQuestion(part, parts[index - 1], Boolean(options.speakerName)));
    const evidencePrefix = speakerContext + applicationContext;
    const isolated = scopes.length > 0 && scopes.every(scope => evidencePrefix.length + scope.length <= MAX_QUESTION_CHARACTERS);
    // Keep prior conversation used to resolve the topic, without the other asks in the current turn.
    const scopedQuestions = isolated ? scopes.map(scope => evidencePrefix + scope)
        : [contextualQuestion.length <= MAX_QUESTION_CHARACTERS ? contextualQuestion : options.question];
    const source: PersonalEvidenceSelectionCandidate[] = [{ id: `source_segment:${options.contentId}`, type: "source_segment",
        title: options.title, fields: [{ name: "sourceText", text: options.contextText }] }];
    const select = (question: string, candidates = source) => selectPersonalEvidence({
        questionCharacters: MAX_QUESTION_CHARACTERS,
        question, candidates, signal: options.signal, generate: options.generate,
    });

    const contributors = options.contributors ?? [];
    const attributed = !options.speakerName && contributors.length > 1
        ? attributedCandidates(options.contentId, options.title, options.contextText, contributors) : [];
    const independent = options.question === currentQuestion && parts.length === 0;
    const reason = independent ? REASON_ATTRIBUTION.exec(currentQuestion) : null;
    const correction = reason ? `What explanation does the source give for ${reason[3]}?` : undefined;
    const preference = independent && options.speakerName ? QUALIFIED_PREFERENCE.exec(currentQuestion) : null;
    const broader = preference && !SPECIFIC_SITUATION.test(preference[2]) ? `${preference[1]}?` : undefined;
    const alternative = correction ?? broader;
    const alternativeScope = correction ?? (broader ? speakerContext + broader : undefined);
    const alternativeResult = alternativeScope && alternativeScope.length <= MAX_QUESTION_CHARACTERS
        ? select(alternativeScope)
        : undefined;
    const speakerResult = attributed.length && (correction ?? contextualQuestion).length <= MAX_QUESTION_CHARACTERS
        // An attribution lookup can add provenance. The complete-source check still controls admission.
        ? select(correction ?? contextualQuestion, attributed.map(item => item.candidate)).catch(() => undefined)
        : undefined;
    const [results, partial, attribution] = await Promise.all([
        Promise.all(scopedQuestions.map(question => select(question))), alternativeResult, speakerResult,
    ]);
    const speakers = attributed.filter(item => attribution?.ids.includes(item.candidate.id)).map(item => item.name);
    const attributionInfo = speakers.length ? { speakers } : null;
    const supported = results.filter(result => result.ids.length > 0);
    if (supported.length) {
        if (!isolated || results.length === supported.length) return attributionInfo;
        const supportedParts = scopes.filter((_, index) => results[index].ids.length > 0);
        const missing = parts.filter((_, index) => results[index].ids.length === 0);
        return { ...attributionInfo, answerQuestion: supportedParts.join("\n"),
            limitations: missing.map(part => `The source doesn’t establish an answer to “${quoteQuestion(part)}”`) };
    }
    const limitation = reason
        ? `The source doesn’t establish that ${quoteQuestion(reason[1] ?? reason[2])} gave a reason for ${quoteQuestion(reason[3])}.`
        : preference && `The source doesn’t connect that preference specifically to ${quoteQuestion(preference[2])}.`;
    if (partial?.ids.length && alternative && limitation) {
        return { ...attributionInfo, answerQuestion: alternative, limitations: [limitation] };
    }
    return /\b(why|reasons?|motives?|motivations?|causes?|caused|because)\b/i.test(currentQuestion)
        ? AUTHOR_UNSUPPORTED_CAUSE : AUTHOR_UNSUPPORTED_QUESTION;
}
