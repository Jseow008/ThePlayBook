import "server-only";
import { selectPersonalEvidence, type PersonalEvidenceSelectionCandidate, type PersonalEvidenceSelectionGenerator } from "./personal-evidence-selector";

export const AUTHOR_UNSUPPORTED_CAUSE = "The source does not state a reason for that, so I cannot establish why.";
export const AUTHOR_UNSUPPORTED_QUESTION = "I can explore the arguments and applications of this source, but the supplied text does not establish an answer to that question.";

const MAX_QUESTION_CHARACTERS = 20_000;
const APPLICATION_QUESTION = /^(?:(?:can|could|would) you (?:please )?(?:explain|show me|tell me) )?how\b[^?\n]*\b(?:apply\b|(?:can|could|would|might|should) (?:you|I|we) use\b)/i;
const REASON_ATTRIBUTION = /^what (?:did [^?\n]+? say (?:was|is) the reason|reason did [^?\n]+? give) for ([^?\n]+)\?$/i;
const QUALIFIED_PREFERENCE = /^(why (?:do|does) [^?\n]+?\b(?:prefer|favou?r)\b [^?\n]+?)(?:,? (?:when|while) (\p{L}+ing\b[^?\n]*))\?$/iu;
const SPECIFIC_SITUATION = /[\p{N}"“”`]|\b(?:the|that|this|these|those|last|first|your|his|her|their)\b/iu;
const SPEECH_ATTRIBUTION = /^(?::\s*\S|\s+(?:said|says|explained|explains|argued|argues|described|describes|noted|notes|stated|states|recalled|recalls|suggested|suggests)\b)/i;

function evidenceQuestionParts(question: string): string[] {
    if (!/["“”`]/.test(question)) {
        const parts = question.split(/(?:\?\s+|,?\s+(?:and|but)\s+)(?=(?:who|what|when|where|why|how|which)\b)/i);
        if (parts.length > 1 && parts.length <= 3) return parts;
    }
    return [];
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

type AnswerAttribution = { speakers: string[] };

/** Reuse the existing selector and its unchanged relationship/authority rules. */
export async function checkAuthorEvidence(options: {
    contentId: string; title: string; contextText: string; question: string; currentQuestion?: string; speakerName: string | null;
    contributors?: readonly string[];
    signal: AbortSignal; generate?: PersonalEvidenceSelectionGenerator;
}): Promise<string | AnswerAttribution | null> {
    const currentQuestion = options.currentQuestion ?? options.question;
    const speakerContext = options.speakerName && /\b(?:you|your|yours|yourself)\b/i.test(options.question)
        ? `Verified catalog speaker: ${JSON.stringify(options.speakerName)}. This identifies the speaker addressed as "you" in this chat.\n\n`
        : "";
    const applicationContext = APPLICATION_QUESTION.test(currentQuestion.trim())
        ? "For an application to a hypothetical situation, check for a specific source principle that directly informs it. Preserve any factual premise and require source evidence for claims about actual people, events or reasons.\n\n"
        : "";
    const contextualQuestion = speakerContext + applicationContext + options.question;
    const questions = evidenceQuestionParts(currentQuestion).map(part => `${contextualQuestion}\n\nPart to check on its own (the full request supplies context):\n${part}`);
    // The selector allows one assessment per source ID. Check independent
    // facets separately so a missing fact cannot invalidate a supported one.
    const scopedQuestions = questions.length && questions.every(question => question.length <= MAX_QUESTION_CHARACTERS)
        ? questions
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
    const independent = options.question === currentQuestion && questions.length === 0;
    const activity = independent ? REASON_ATTRIBUTION.exec(currentQuestion)?.[1] : undefined;
    const correction = activity ? `What explanation does the source give for ${activity}?` : undefined;
    const preference = independent && options.speakerName ? QUALIFIED_PREFERENCE.exec(currentQuestion) : null;
    const broader = preference && !SPECIFIC_SITUATION.test(preference[2]) ? `${speakerContext}${preference[1]}?` : undefined;
    const alternative = correction ?? broader;
    const alternativeResult = alternative && alternative.length <= MAX_QUESTION_CHARACTERS
        ? select(alternative)
        : undefined;
    const speakerResult = attributed.length && (correction ?? contextualQuestion).length <= MAX_QUESTION_CHARACTERS
        // An attribution lookup can add provenance. The complete-source check still controls admission.
        ? select(correction ?? contextualQuestion, attributed.map(item => item.candidate)).catch(() => undefined)
        : undefined;
    const [results, partial, attribution] = await Promise.all([
        Promise.all(scopedQuestions.map(question => select(question))), alternativeResult, speakerResult,
    ]);
    if (results.some(result => result.ids.length) || partial?.ids.length) {
        const speakers = attributed.filter(item => attribution?.ids.includes(item.candidate.id)).map(item => item.name);
        return speakers.length ? { speakers } : null;
    }
    return /\b(why|reasons?|motives?|motivations?|causes?|caused|because)\b/i.test(currentQuestion)
        ? AUTHOR_UNSUPPORTED_CAUSE : AUTHOR_UNSUPPORTED_QUESTION;
}
