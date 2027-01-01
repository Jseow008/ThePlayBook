import "server-only";
import { CORE_ARGUMENT } from "@/lib/author-chat-suggestions";
import { PERSONAL_EVIDENCE_SELECTOR_LIMITS, PersonalEvidenceSelectionError, selectPersonalEvidence, type PersonalEvidenceSelectionCandidate, type PersonalEvidenceSelectionGenerator } from "./personal-evidence-selector";

export const AUTHOR_UNSUPPORTED_CAUSE = "The source does not state a reason for that, so I cannot establish why.";
export const AUTHOR_UNSUPPORTED_QUESTION = "I can explore the arguments and applications of this source, but the supplied text does not establish an answer to that question.";

const MAX_QUESTION_CHARACTERS = 20_000;
const APPLICATION_QUESTION = /^(?:(?:(?:can|could|would) you (?:please )?|please )(?:explain|show me|tell me) )?how\b[^?\n]*\b(?:apply\b|(?:can|could|would|might|should) (?:you|I|we) use\b)/i;
const CONTEXTUAL_APPLICATION = /^(?:(?:(?:can|could|would) you (?:please )?|please )(?:explain|show me|tell me) )?(?:how|what) (?:(?:this|that|it) (?:could|would|might)|(?:could|would|might) (?:this|that|it)) (?:look|help|work|mean|matter|show up|play out)\b/i;
const CONDITIONAL_MEANING = /^what (?:could|would|might) (?:this|that|it) mean ((?:when|if) [^?\n]+)\?$/i;
const APPLICATION_CONTEXT = "For an application to a hypothetical situation, check for a specific source principle that directly informs it. Preserve any factual premise and require source evidence for claims about actual people, events or reasons.\n\n";
const REASON_ATTRIBUTION = /^what (?:did ([^?\n]+?) say (?:was|is) the reason|reason did ([^?\n]+?) give) for ([^?\n]+)\?$/i;
const SOURCE_IDEA = /^(what (?:advice|caution|guidance|lesson|warning)) do you (?:give|offer) ((?:about|on) [^?\n]+)\?$/i;
const ELLIPTICAL_REASON = /^what reason did [^?\n]+ give\?$/i;
const FACET_REFERENCE = /^why\?$|\b(?:there|then|his|him|her|their|that idea|that view|that decision|the same (?:event|decision|view))\b|\b(?:did|does|was|were) (?:he|she|it|they)\b/i;
const COMPARISON_REFERENCE = /^(?:what (?:was|is) (?:that|this|the) comparison|what did (?:that|this|the) comparison (?:find|show|reveal)|how (?:(?:are|were) (?:they|the two) different|(?:do|did) (?:they|the two) (?:compare|differ)))\?$/i;
const ATTRIBUTED_COMPARISON = /^(?:(?:was|is) [^?\n]+? who|(?:did|does) [^?\n]+?) (?:compare[ds]?|contrast(?:ed|s)?) ([^?\n]+)\?$/i;
const CONCEPT_CREDIT = /^(?:was|is) [^?\n]+? (?:the )?(?:researcher|author|speaker|person|guest|host) who ((?:identified|introduced|coined|developed|discovered) ([^?\n]+))\?$/i;
const CONCEPT_SUBJECT = /^((?:when|where|how|why|what) (?:exactly )?(?:is|was|does|did|can|could|would|might) )it\b/i;
const SOURCE_SECTION_SEPARATOR = "\n\n---\n\n";
const SOURCE_SECTION_BOUNDARY = /\n\n---\n\n(?=## )/;
const NAMED_SUBJECT = /\b[dD](?:id|oes) (\p{Lu}[\p{L}\p{M}'’-]*(?: \p{Lu}[\p{L}\p{M}'’-]*)*)(?=\s+\p{Ll})/u;
const SUBJECT_REFERENCE = /\b(?:he|she|his|him)\b|\bher\b(?=\s+(?:own|views?|thinking|reason|choice|qualities|confidence|work|ideas?|beliefs?)\b)/gi;
const STATED_PURPOSE = /^what (?:is|was) its (?:stated |documented )?(purpose|goal|function|benefit)\?$/i;
const DATED_METHOD = /^when (?:was|is) ([^?\n]+?['’]s) (?:first |earliest )?([^?\n]+)\?$/i;
const SPEAKER_CREDIT_QUESTION = /^who (?:raised|brought up|discussed|described|highlighted|mentioned) ([^?\n]+)\?$/i;
const PERSONA_CAUSE = /^why did you (?=\p{L})/iu;
const PERSONA_METHOD = /^(how) (do|did) you (?=\p{L})/iu;
const CONDITIONAL_METHOD = /^(how (?:do|did) you [^?"“”\n]+?),? if ([^?"“”\n]+)\?$/iu;
const COST_REPORT = /^what cost did ([\p{L}][\p{L}\p{M}'’ -]*?) (report|record|estimate|measure)\?$/iu;
const SOURCE_HOST_QUESTION = /^who (?:hosted|hosts) (?:the|this) (?:talk|discussion|conversation|podcast|episode|interview|panel)\?$/i;
const PREFERRED_METHOD = /^(?:which|what) (method|approach|technique|practice) did ([\p{L}][\p{L}\p{M}'’ -]+?) (?:prefer|favou?r)\?$/iu;
const SPECIFIC_APPLICATION = /[\p{N}"“”`]|\b(?:exact|first|last|wrote|said|letter|diary|reported|recorded)\b/iu;
const FEEDBACK_OUTCOME = /^(?:what|how) (?:did|does|would|could|can)\b[^?\n]*\b(?:achiev(?:e|es|ed)|accomplish(?:es|ed)?|do(?:es)?|enabl(?:e|es|ed)|allow(?:s|ed)?|help(?:s|ed)?|improv(?:e|es|ed)|(?:make|makes|made) possible)\b[^?\n]*\?$/i;
const FEEDBACK_PRIVACY = /\b(private|confidential) (?=(?:(?:written|anonymous) )?(?:feedback|responses?|comments?|submissions?|replies|answers?)\b)/i;
const EXACT_FEEDBACK = /\b(?:exact|verbatim|word[ -]for[ -]word)\b/i;
const PRIVACY_LANGUAGE = /\b(?:privat(?:e|ely)|confidential(?:ly|ity)?|restricted access|only (?:the |their )?[^.!?\n]{1,35} (?:could |can )?(?:read|view|see|access))\b/i;
const STUDY_REFERENCE = /\b(?:studies|studying|scholarship|bursary|tuition|school|university|college|academy|degree|education|course)\b/i;
const OUTLOOK_CHANGE_THERE = /^(how did (?:your |(?:his|her|their) )?(?:outlook|views?|thinking|perspective|convictions?) change) there\?$/i;
const QUESTION_PART_TOKENS = /"(?:\\.|[^"\\])*"|“[^”]*”|`[^`]*`|["“”`]|((?:\?\s+|,?\s+(?:and|but)\s+)(?=(?:who|what|when|where|why|how|which|did|does|do|was|were|is|are)\b))/gi;
const QUALIFIED_PREFERENCE = /^(why (?:do|does) [^?\n]+?\b(?:prefer|favou?r)\b [^?\n]+?)(?:,? (?:when|while) (\p{L}+ing\b[^?\n]*))\?$/iu;
const METHOD_PREFERENCE = /^why do you (?:prefer|favou?r) to ([^?\n]+)\?$/iu;
const METHOD_CHOICE = /^why did [^?\n]+? (?:choose|pick|select|adopt) (?:that|this|the) (?:method|approach|practice|technique) ((?:for|of) [^?\n]+)\?$/i;
const SPECIFIC_SITUATION = /[\p{N}"“”`]|\b(?:the|that|this|these|those|last|first|your|his|her|their)\b/iu;
const SPEECH_ATTRIBUTION = /^(?::\s*\S|\s+(?:said|says|explained|explains|argued|argues|described|describes|noted|notes|stated|states|recalled|recalls|suggested|suggests)\b)/i;

function evidenceQuestionParts(question: string): string[] {
    const parts: string[] = [];
    let start = 0;
    for (const token of question.matchAll(QUESTION_PART_TOKENS)) {
        if (!token[1]) {
            if (token[0].length === 1) return []; // An unmatched quotation mark makes clause boundaries unreliable.
            continue;
        }
        parts.push(question.slice(start, token.index));
        start = token.index + token[0].length;
        if (parts.length === 3) return [];
    }
    if (!parts.length) return [];
    return [...parts, question.slice(start)].map(part => part.trim().replace(/\??$/, "?"));
}

function facetQuestion(part: string, precedingPart: string | undefined) {
    if (SOURCE_HOST_QUESTION.test(part)) return "Who does the source identify as the host?";
    const credit = SPEAKER_CREDIT_QUESTION.exec(part);
    if (credit) return `Who does the source identify as discussing ${credit[1]}?`;
    if (!precedingPart) return part;
    const purpose = STATED_PURPOSE.exec(part);
    const method = purpose && DATED_METHOD.exec(precedingPart);
    if (purpose && method) return `What ${purpose[1]} does the source give for ${method[1] + " " + method[2]} as a method?`;
    const comparisonReference = COMPARISON_REFERENCE.test(part);
    // Resolve the subject of a comparison without carrying forward the proposed speaker.
    const comparison = comparisonReference ? ATTRIBUTED_COMPARISON.exec(precedingPart) : null;
    if (comparison) return `What does the source say when comparing ${comparison[1]}? Name the people explicitly credited for the relevant actions or remarks, if the source identifies them.`;
    const concept = CONCEPT_SUBJECT.test(part) ? CONCEPT_CREDIT.exec(precedingPart) : null;
    if (concept) return part.replace(CONCEPT_SUBJECT, (_, prefix: string) => prefix + concept[2]);
    const reason = ELLIPTICAL_REASON.test(part) ? REASON_ATTRIBUTION.exec(precedingPart) : null;
    if (reason) return `${part.slice(0, -1)} for ${reason[3]}?`;
    const subject = NAMED_SUBJECT.exec(precedingPart);
    if (subject && !NAMED_SUBJECT.test(part) && !/\p{Lu}/u.test(precedingPart.slice(subject.index + subject[0].length)) && !/["“”`]/.test(part)) {
        const resolved = part.replace(SUBJECT_REFERENCE, reference => /^(?:his|her)$/i.test(reference) ? `${subject[1]}’s` : subject[1]);
        if (resolved !== part && !FACET_REFERENCE.test(resolved)) return resolved;
    }
    // Supply a reference only when the second question explicitly depends on it.
    return comparisonReference || FACET_REFERENCE.test(part) ? `Earlier clause for reference: ${precedingPart}\nCurrent question: ${part}` : part;
}

function facetAlternative(question: string, precedingPart: string | undefined, speakerName: string | null) {
    if (/["“”`]/.test(question)) return;
    const privacy = !EXACT_FEEDBACK.test(question) && FEEDBACK_OUTCOME.test(question) ? FEEDBACK_PRIVACY.exec(question) : null;
    if (privacy) return { question: facetQuestion(question.replace(privacy[0], ""), precedingPart), requiresPrivacy: true,
        limitation: `The source doesn’t establish whether the feedback was ${privacy[1].toLowerCase()}.` };
    const place = speakerName && precedingPart && STUDY_REFERENCE.test(precedingPart) ? OUTLOOK_CHANGE_THERE.exec(question) : null;
    if (place) return { question: `${place[1]} during your studies?`, requiresPrivacy: false,
        limitation: "The source describes the change during the period of study. It doesn’t say how the change can be attributed to that specific place." };
    const method = PREFERRED_METHOD.exec(question);
    if (method) return { question: `What ${method[1]} does the source describe ${method[2]} using?`, requiresPrivacy: false,
        limitation: `The source describes ${quoteQuestion(method[2])}’s ${method[1]}. It doesn’t establish a preference between methods.` };
    const preferredAction = speakerName ? METHOD_PREFERENCE.exec(question) : null;
    if (preferredAction && !/\b(?:when|while|over|rather than|instead of|that|this|it)\b/i.test(preferredAction[1])) {
        return { question: `What reason does the source give for ${speakerName} using this method: ${preferredAction[1]}?`, requiresPrivacy: false,
            limitation: "The source doesn’t establish a preference between methods." };
    }
    const methodChoice = METHOD_CHOICE.exec(question);
    if (methodChoice) return { question: `What rationale does the source give for using the method ${methodChoice[1]}?`, requiresPrivacy: false,
        limitation: "The source doesn’t establish a personal reason for choosing that method." };
    const conceptCredit = CONCEPT_CREDIT.exec(question);
    if (conceptCredit) return { question: `Who does the source identify as the person who ${conceptCredit[1]}?`, requiresPrivacy: false,
        limitation: `The source doesn’t support the proposed attribution in “${quoteQuestion(question)}”` };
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

type AuthorEvidenceAnswer = { speakers?: string[]; answerQuestion?: string; limitations?: string[]; sourceContext?: string };
type FacetEvidence = { ids: readonly string[]; failure?: PersonalEvidenceSelectionError };

/** Reuse the existing selector and its unchanged relationship/authority rules. */
export async function checkAuthorEvidence(options: {
    contentId: string; title: string; contextText: string; question: string; currentQuestion?: string; speakerName: string | null;
    scopeToCausalPassages?: boolean;
    wholeWork?: boolean;
    neutralNarration?: boolean;
    contributors?: readonly string[];
    signal: AbortSignal; generate?: PersonalEvidenceSelectionGenerator;
}): Promise<string | AuthorEvidenceAnswer | null> {
    const currentQuestion = options.currentQuestion ?? options.question;
    const speakerContext = (question: string) => options.speakerName && /\b(?:you|your|yours|yourself)\b/i.test(question)
        ? `Verified catalog speaker: ${JSON.stringify(options.speakerName)}. This identifies the speaker addressed as "you" in this chat.\n\n`
        : "";
    const topic = options.question.endsWith(currentQuestion) ? options.question.slice(0, -currentQuestion.length) : null;
    const applicationContext = (part: string) => APPLICATION_QUESTION.test(part) || (topic && CONTEXTUAL_APPLICATION.test(part)) ? APPLICATION_CONTEXT : "";
    const withDocumentedSpeaker = (question: string) => options.speakerName
        ? question.replace(PERSONA_METHOD, (_, lead: string, auxiliary: string) =>
            `${lead} ${auxiliary.toLowerCase() === "do" ? "does" : "did"} ${options.speakerName} `)
        : question;
    const currentScope = topic === null ? options.question
        : topic + (SOURCE_HOST_QUESTION.test(currentQuestion) ? facetQuestion(currentQuestion, undefined) : withDocumentedSpeaker(currentQuestion));
    const contextualQuestion = speakerContext(currentScope) + applicationContext(currentQuestion) + currentScope;
    const parts = topic === null ? [] : evidenceQuestionParts(currentQuestion);
    const scopes = parts.map((part, index) => {
        const idea = options.speakerName ? SOURCE_IDEA.exec(part) : null;
        const question = idea ? `${idea[1]} does this work offer ${idea[2]}?` : facetQuestion(part, parts[index - 1]);
        const answerQuestion = (topic ?? "") + question;
        const cost = COST_REPORT.exec(question);
        const checkedQuestion = cost ? `Did ${cost[1]} ${cost[2]} a cost?`
            : options.speakerName && PERSONA_CAUSE.test(question)
                ? question.replace(PERSONA_CAUSE, () => `Why did ${options.speakerName} `)
                : withDocumentedSpeaker(question);
        const authorityQuestion = (topic ?? "") + checkedQuestion;
        return { answerQuestion, evidenceQuestion: (idea ? "" : speakerContext(authorityQuestion)) + applicationContext(part) + authorityQuestion };
    });
    const isolated = scopes.length > 0 && scopes.every(scope => scope.evidenceQuestion.length <= MAX_QUESTION_CHARACTERS);
    // Keep prior conversation used to resolve the topic, without the other asks in the current turn.
    const scopedQuestions = isolated ? scopes.map(scope => scope.evidenceQuestion)
        : [contextualQuestion.length <= MAX_QUESTION_CHARACTERS ? contextualQuestion : options.question];
    const comparisonPair = isolated && parts.length === 2 && COMPARISON_REFERENCE.test(parts[1]) && ATTRIBUTED_COMPARISON.test(parts[0]);
    const sections = comparisonPair || options.scopeToCausalPassages || (isolated && parts.some(part => SPEAKER_CREDIT_QUESTION.test(part)))
        ? options.contextText.split(SOURCE_SECTION_BOUNDARY)
        : [options.contextText];
    const candidatesFor = (texts: string[]): PersonalEvidenceSelectionCandidate[] => texts.map((text, index) => ({
        id: texts.length === 1 ? `source_segment:${options.contentId}` : `source_segment:${options.contentId}:${index}`,
        type: "source_segment", title: options.title, fields: [{ name: "sourceText", text }],
    }));
    const source = candidatesFor(sections);
    const select = (question: string, candidates = source) => selectPersonalEvidence({
        questionCharacters: MAX_QUESTION_CHARACTERS,
        question, candidates, signal: options.signal, generate: options.generate,
    });
    const checkFacet = async (question: string): Promise<FacetEvidence> => {
        try {
            return await select(question);
        } catch (error) {
            options.signal.throwIfAborted();
            if (error instanceof PersonalEvidenceSelectionError
                && ["UNAVAILABLE", "INVALID_SELECTION", "DEADLINE_EXCEEDED"].includes(error.code)) {
                return { ids: [], failure: error };
            }
            throw error;
        }
    };

    const contributors = options.contributors ?? [];
    const attributed = (options.neutralNarration || !options.speakerName) && contributors.length > 1
        ? attributedCandidates(options.contentId, options.title, options.contextText, contributors) : [];
    const independent = options.question === currentQuestion && parts.length === 0;
    const reason = independent ? REASON_ATTRIBUTION.exec(currentQuestion) : null;
    const correction = reason ? `What explanation does the source give for ${reason[3]}?` : undefined;
    const preference = independent && options.speakerName ? QUALIFIED_PREFERENCE.exec(currentQuestion) : null;
    const condition = independent && options.speakerName ? CONDITIONAL_METHOD.exec(currentQuestion) : null;
    const broader = preference && !SPECIFIC_SITUATION.test(preference[2]) ? `${preference[1]}?`
        : condition ? `${condition[1]}?` : undefined;
    const alternative = correction ?? broader;
    const alternativeScope = correction ?? (broader ? speakerContext(broader) + withDocumentedSpeaker(broader) : undefined);
    const alternativeResult = alternativeScope && alternativeScope.length <= MAX_QUESTION_CHARACTERS
        ? checkFacet(alternativeScope)
        : undefined;
    const speakerResult = attributed.length && (correction ?? contextualQuestion).length <= MAX_QUESTION_CHARACTERS
        // An attribution lookup can add provenance. The complete-source check still controls admission.
        ? select(correction ?? contextualQuestion, attributed.map(item => item.candidate)).catch(() => undefined)
        : undefined;
    const facetPlans = parts.length && !isolated ? [] : (isolated ? parts : [currentQuestion]).map((part, index) => {
        const fallback = facetAlternative(part, parts[index - 1], options.speakerName);
        if (!fallback || topic === null) return;
        const answerQuestion = topic + fallback.question;
        const question = speakerContext(answerQuestion) + applicationContext(part) + answerQuestion;
        if (question.length > MAX_QUESTION_CHARACTERS) return;
        return { ...fallback, question, answerQuestion };
    });
    const [initialResults, partial, attribution, checkedAlternatives] = await Promise.all([
        Promise.all(scopedQuestions.map(question => checkFacet(question))), alternativeResult, speakerResult,
        Promise.all(facetPlans.map(async plan => plan && { ...plan, evidence: await checkFacet(plan.question) })),
    ]);
    const alternatives = checkedAlternatives.map(plan => plan?.evidence.ids.length ? plan : undefined);
    const speakers = attributed.filter(item => attribution?.ids.includes(item.candidate.id)).map(item => item.name);
    const attributionInfo = speakers.length ? { speakers } : null;
    const boundedApplication = !isolated && topic && CONTEXTUAL_APPLICATION.test(currentQuestion) && !SPECIFIC_APPLICATION.test(currentQuestion);
    if (boundedApplication && speakers.length) return attributionInfo;
    // Retry a failed read once only when no independent result can answer the reader.
    let results = initialResults;
    if (!results.some(result => result.ids.length) && !partial?.ids.length && !alternatives.some(Boolean)
        && results.some(result => result.failure && result.failure.code !== "DEADLINE_EXCEEDED")) {
        results = await Promise.all(results.map((result, index) => result.failure && result.failure.code !== "DEADLINE_EXCEEDED"
            ? checkFacet(scopedQuestions[index]) : result));
    }
    const privacyEvidencePossible = PRIVACY_LANGUAGE.test(options.contextText);
    // Anonymity alone does not establish who can see a response.
    const supported = results.map((result, index) => result.ids.length > 0 && (!facetPlans[index]?.requiresPrivacy || privacyEvidencePossible));
    // Keep adjacent remarks out of the evidence for comparisons and resolved causal references.
    const selectedSections = sections.length > 1
        ? new Set(results.flatMap((result, index) => supported[index] ? result.ids : alternatives[index]?.evidence.ids ?? []))
        : null;
    const sourceContext = selectedSections?.size
        ? source.filter(candidate => selectedSections.has(candidate.id)).map(candidate => candidate.fields[0].text).join(SOURCE_SECTION_SEPARATOR)
        : undefined;
    const answerEvidence = sourceContext ? { ...attributionInfo, sourceContext } : attributionInfo;
    if (supported.every(Boolean)) return answerEvidence;
    const supportedParts = supported.flatMap((direct, index) => direct ? [scopes[index].answerQuestion] : alternatives[index]?.answerQuestion ?? []);
    if (supportedParts.length) {
        const limitations = supported.flatMap((direct, index) => {
            if (direct) return [];
            const question = quoteQuestion(parts[index] ?? currentQuestion);
            if (results[index].failure || checkedAlternatives[index]?.evidence.failure) return `I couldn’t verify this part of the question: “${question}”`;
            return alternatives[index]?.limitation ?? `The source doesn’t establish an answer to “${question}”`;
        });
        return { ...answerEvidence, answerQuestion: supportedParts.join("\n"), limitations };
    }
    const limitation = reason
        ? `The source doesn’t establish that ${quoteQuestion(reason[1] ?? reason[2])} gave a reason for ${quoteQuestion(reason[3])}.`
        : preference ? `The source doesn’t connect that preference specifically to ${quoteQuestion(preference[2])}.`
            : condition && `The source doesn’t establish how that works if ${quoteQuestion(condition[2])}.`;
    if (partial?.ids.length && alternative && limitation) {
        return { ...attributionInfo, answerQuestion: alternative, limitations: [results[0].failure
            ? `I couldn’t verify this part of the question: “${quoteQuestion(currentQuestion)}”` : limitation] };
    }
    const situation = boundedApplication ? CONDITIONAL_MEANING.exec(currentQuestion)?.[1] : undefined;
    if (situation) {
        const applicationQuestion = `${topic}How could the ideas from the earlier question help ${situation}?`;
        const clarifiedScope = APPLICATION_CONTEXT + speakerContext(applicationQuestion) + applicationQuestion;
        if (clarifiedScope.length <= MAX_QUESTION_CHARACTERS) {
            const evidence = await checkFacet(clarifiedScope);
            if (evidence.ids.length) return attributionInfo;
            if (evidence.failure) throw evidence.failure;
        }
    }
    const failure = results.find(result => result.failure)?.failure ?? partial?.failure
        ?? checkedAlternatives.find(plan => plan?.evidence.failure)?.evidence.failure;
    if (failure) throw failure;
    // A multi-topic work may have several arguments and no single thesis.
    // Only a fixed overview can be admitted by a directly supported section.
    if (options.wholeWork && options.question === CORE_ARGUMENT && currentQuestion === CORE_ARGUMENT) {
        const passages = options.contextText.split(SOURCE_SECTION_BOUNDARY);
        if (passages.length > 1 && passages.length <= PERSONAL_EVIDENCE_SELECTOR_LIMITS.candidates) {
            const candidates = candidatesFor(passages);
            const sectionEvidence = await select(CORE_ARGUMENT, candidates);
            if (sectionEvidence.ids.length) return attributionInfo;

            // The selector can reject every section because the question does
            // not specify which one. Bound the last check to one named section.
            // Body length chooses what to inspect. Only direct support admits it.
            let focus: PersonalEvidenceSelectionCandidate | undefined;
            let longest = 0;
            for (const candidate of candidates) {
                const text = candidate.fields[0].text;
                const heading = /^## ([^\n]+)\n/.exec(text);
                if (!heading) continue;
                const length = text.slice(heading[0].length).trim().length;
                if (length <= longest) continue;
                longest = length;
                focus = { ...candidate, title: heading[1] };
            }
            if (focus && (await select(CORE_ARGUMENT, [focus])).ids.length) return attributionInfo;
        }
    }
    return /\b(why|reasons?|motives?|motivations?|causes?|caused|because)\b/i.test(currentQuestion)
        ? AUTHOR_UNSUPPORTED_CAUSE : AUTHOR_UNSUPPORTED_QUESTION;
}
