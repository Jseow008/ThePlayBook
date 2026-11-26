import "server-only";
import { selectPersonalEvidence, type PersonalEvidenceSelectionGenerator } from "./personal-evidence-selector";

export const AUTHOR_UNSUPPORTED_CAUSE = "The source does not state a reason for that, so I cannot establish why.";
export const AUTHOR_UNSUPPORTED_QUESTION = "I can explore the arguments and applications of this source, but the supplied text does not establish an answer to that question.";

const MAX_QUESTION_CHARACTERS = 20_000;
const APPLICATION_QUESTION = /^(?:(?:can|could|would) you (?:please )?(?:explain|show me|tell me) )?how\b[^?\n]*\b(?:apply\b|(?:can|could|would|might|should) (?:you|I|we) use\b)/i;
const REASON_ATTRIBUTION = /^what (?:did [^?\n]+? say (?:was|is) the reason|reason did [^?\n]+? give) for ([^?\n]+)\?$/i;

function evidenceQuestionParts(question: string): string[] {
    if (!/["“”`]/.test(question)) {
        const parts = question.split(/(?:\?\s+|,?\s+(?:and|but)\s+)(?=(?:who|what|when|where|why|how|which)\b)/i);
        if (parts.length > 1 && parts.length <= 3) return parts;
    }
    // A neutral source discussion can correct who actually stated a reason
    // while leaving the reader's proposed attribution as a question.
    const activity = REASON_ATTRIBUTION.exec(question)?.[1];
    return activity ? [question, `What reason for ${activity} does the source directly give, and who states that reason?`] : [];
}

/** Reuse the existing selector and its unchanged relationship/authority rules. */
export async function checkAuthorEvidence(options: {
    contentId: string; title: string; contextText: string; question: string; currentQuestion?: string; speakerName: string | null;
    signal: AbortSignal; generate?: PersonalEvidenceSelectionGenerator;
}): Promise<string | null> {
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
    const results = await Promise.all(scopedQuestions.map(question => selectPersonalEvidence({
        questionCharacters: MAX_QUESTION_CHARACTERS,
        question,
        candidates: [{ id: `source_segment:${options.contentId}`, type: "source_segment", title: options.title,
            fields: [{ name: "sourceText", text: options.contextText }] }],
        signal: options.signal, generate: options.generate,
    })));
    if (results.some(result => result.ids.length)) return null;
    return /\b(why|reasons?|motives?|motivations?|causes?|caused|because)\b/i.test(currentQuestion)
        ? AUTHOR_UNSUPPORTED_CAUSE : AUTHOR_UNSUPPORTED_QUESTION;
}
