import "server-only";
import { detectAskIntent, isLibraryAuthorFollowup } from "./retrieval-generation";

type UserContextMessage = { role: "user" | "assistant"; content: string };
export const FOLLOW_UP_CLARIFICATION = "Which topic, theme, or point should I find support for? Name it in your question so I can check your current saved evidence.";
const MAX_PRIOR_USER_TURNS = 3;
const MAX_SEMANTIC_QUESTION_CHARACTERS = 2_000;
// The demonstrative is the subject or object of the inquiry. A noun phrase
// like "this work describes" or a conjunction like "argue that" is independent.
const AUTHOR_CHAT_LEAD_IN = /^(?:(?:how )?(?:can|could|would|will) you (?:please )?|please )(?:explain|tell me|show me)\s+/i;
const AUTHOR_CHAT_INTERROGATIVE = /^(?:how|why|what|when) (?:(?:exactly|specifically) )?(?:(?:do|does|did|can|could|would|will|might|should) )?/i;
const AUTHOR_CHAT_IMPLICIT_SUBJECT = /^(?:that|this|it) (?:(?:can|could|would|will|might|should) )?(?:show(?:s|ed)? up|play(?:s|ed)? out|appl(?:y|ies|ied)|matters?|works?|look(?:s|ed)?(?: like)?|means?|change(?:s|d)?|contrasts?|compares?|relates?)(?=$|[?.!,;:]|\s+(?:after|before|for|at|with|during|to|on|in|when|if|under|once|the next time|next time)\b)/i;
const AUTHOR_CHAT_DEFINITION = /^what (?:(?:does|did) it mean|would it mean) to (?![^?\n]*\b(?:that|this|it)\b)\p{L}[^?\n]*/iu;
const AUTHOR_CHAT_REFERENCE = /^(?:(?:that|this|it) (?:(?:can|could|would|will|might|should|(?:(?:is|was) )?(?:supposed|intended) to) )?(?:(?:help|affect|support|benefit|allow|enable|achieve|accomplish|make|do)(?:s|ed)?)|(?:you|I|we) (?:apply|use|mean by) (?:that|this|it))\b/i;
const AUTHOR_CHAT_PURPOSE_REFERENCE = /^(?:how|what) (?:is|are|was|were) (?:that|this|it|those) (?:supposed|intended) to (?:help|benefit|achieve|enable|make|do)\b/i;
const AUTHOR_CHAT_WORDING_REFERENCE = /^(?:(?:was|is) (?:the )?(?:exact )?(?:wording|words|phrase|sentence|quote|quotation) (?:that )?you (?:used|wrote|gave)|(?:exact )?(?:wording|words|phrase|sentence|quote|quotation) (?:did|do) you (?:use|write|give)) (?:for|about) (?:that|this|it)(?=$|[?.!,;:]|\s+(?:in|at|during|on|for|when)\b)/i;
const AUTHOR_CHAT_ABOUT_REFERENCE = /^(?:who|what|when|where|why|how|which)\b[^?\n]*\b(?:about|regarding|supports?) (?:that|this|it)(?=$|[?.!,;:]|\s+(?:in|at|during|on|when)\b)/i;
const AUTHOR_CHAT_CAUSAL_LEAD = /^(?:why (?:(?:exactly|specifically) )?(?:did|does|do|would|might|should) |what (?:made|prompted|led) )/i;
const AUTHOR_CHAT_CAUSAL_SUBJECT = /^(?:[\p{L}\p{M}]+(?:['’.-][\p{L}\p{M}]+)? ){1,5}$/u;
const AUTHOR_CHAT_REPORTED_ACTION = /^(?:(?:what|when|where|why|how) )?did (?!you\b|I\b|we\b)\p{L}/iu;
const AUTHOR_CHAT_NAMED_ACTION = /^(?:[Ww]hat|[Ww]hich|[Ww]hen|[Ww]here|[Ww]hy|[Hh]ow)(?: [\p{L}-]+){0,3} (?:did|does) (?:\p{Lu}[\p{L}\p{M}'’-]+|he|she|they)\b/u;
const AUTHOR_CHAT_ACTION_REFERENCE = /\b(?:do|choose|pick|make|take|decide on|go with|recommend|suggest) (?:it|(?:that|this)(?: (?:choice|decision|move|step|option|(?:(?:meeting|office|workplace) )?(?:setup|arrangement|format)))?)[.?!]*$/i;
const AUTHOR_CHAT_DECISION_REFERENCE = /^what (?:prompted|motivated|explains|led to) (?:that|this) (?:choice|decision|move|step|action|recommendation|suggestion)[.?!]*$/i;
const AUTHOR_CHAT_GUIDANCE_TOPIC = /\b(?:should|advice|advis(?:e|es|ed)|recommend(?:s|ed|ation)?|suggest(?:s|ed)?)\b/i;
const AUTHOR_CHAT_REASON_TOPIC = /^what (?:was|is) ([^?\n]+?)['’]s (?:reason|rationale) for ([^?\n]+)\?$/i;
const AUTHOR_CHAT_EVENT_TOPIC = /^([Ww]here|[Ww]hen) did (\p{Lu}[\p{L}\p{M}’'-]*(?: \p{Lu}[\p{L}\p{M}’'-]*)*) [^?\n]+\?$/u;
const AUTHOR_CHAT_NAMED_TOPIC = /\b(?:this|that) (?:topic|idea|point|theme)\s*:\s*(?=\S)/gi;

function authorCausalSubject(inquiry: string) {
    const causalAction = inquiry.replace(AUTHOR_CHAT_CAUSAL_LEAD, "");
    const action = causalAction !== inquiry ? AUTHOR_CHAT_ACTION_REFERENCE.exec(causalAction) : null;
    const subject = action ? causalAction.slice(0, action.index) : "";
    return AUTHOR_CHAT_CAUSAL_SUBJECT.test(subject) ? subject.trim() : null;
}

function isAuthorCausalReference(inquiry: string) {
    return AUTHOR_CHAT_DECISION_REFERENCE.test(inquiry) || authorCausalSubject(inquiry) !== null;
}

function resolveAuthorCause(topic: string, subject: string | null): string | undefined {
    const reason = AUTHOR_CHAT_REASON_TOPIC.exec(topic);
    const event = AUTHOR_CHAT_EVENT_TOPIC.exec(topic);
    const previousActor = reason?.[1] ?? event?.[2];
    if (!previousActor) return;
    const actor = subject?.replace(/ to$/i, "").toLowerCase();
    if (actor && !/^(?:he|she|they|him|her|them)$/.test(actor) && actor !== previousActor.toLowerCase()) return;
    if (reason) return `What reason does the source give for ${reason[2]}?`;
    const choice = event?.[1].toLowerCase() === "where" ? "choice of location" : "timing";
    return `What reason does the source give for ${previousActor}’s ${choice} in reader question 1?`;
}

function isAuthorChatReference(question: string) {
    const inquiry = question.trim().replace(AUTHOR_CHAT_LEAD_IN, "");
    const clause = inquiry.replace(AUTHOR_CHAT_INTERROGATIVE, "");
    return AUTHOR_CHAT_PURPOSE_REFERENCE.test(inquiry) || AUTHOR_CHAT_ABOUT_REFERENCE.test(inquiry)
        || isAuthorCausalReference(inquiry)
        || (clause !== inquiry && ((AUTHOR_CHAT_IMPLICIT_SUBJECT.test(clause) && !AUTHOR_CHAT_DEFINITION.test(inquiry)) || AUTHOR_CHAT_REFERENCE.test(clause)
            || (/^what\b/i.test(inquiry) && AUTHOR_CHAT_WORDING_REFERENCE.test(clause))));
}

// Only explicit conversational references inherit history. "These notes" and
// "my library" refer to the current data scope, not an earlier conversation.
function refersToEarlierTurn(question: string, authorChat: boolean): boolean {
    return (authorChat && isAuthorChatReference(question))
        || bareRecordRequest(question) !== null
        || (!authorChat && /\b(?:that|this|same) approach\b/i.test(question))
        || /\b(?:last|previous|earlier) (?:answer|response|question|point|theme)\b/i.test(question)
        || /\b(?:current|that|this|same|those|these) (?:themes?|ideas?|points?|topics?|approaches?|claims?|answers?|responses?)\b/i.test(
            authorChat ? question.replace(AUTHOR_CHAT_NAMED_TOPIC, "") : question)
        || /\b(?:that|this|same|previous|earlier|last) (?:saved )?(?:note|reflection|highlight|(?:highlighted )?passage|quotation|quote|extract|entry|record|capture)\b(?!\s+(?:about|on|regarding)\s+\S)/i.test(question)
        || /\b(?:that|same|other|previous|earlier) (?:reading|reading session|study session|exercise|practice|example|argument|distinction|habit)\b(?!\s+(?:about|on|regarding)\s+\S)/i.test(question)
        || /\b(?:doing|following|applying|practi[cs]ing) (?:that|this)(?=$|[?,.!;:]|\s+(?:after|before|when|during|while|in|at)\b)/i.test(question)
        || /\b(?:that|this|the same) kind of (?:learner|student|reader|thinker|practice|approach|habit)\b/i.test(question)
        || /\b(?:supports?|backs up|substantiates) (?:that|this|it)[.?!]*$/i.test(question)
        || isLibraryAuthorFollowup(question)
        || (/\b(?:another|contrasting) perspective\b/i.test(question) && !/\b(?:on|about|regarding)\s+\S/i.test(question))
        || /^(?:why\??|how so\??|tell me more[.!?]?|go on[.!?]?|(?:expand|elaborate)(?: on (?:that|this|it))?[.!?]?)$/i.test(question.trim());
}

// A generic request to discover themes supplies no name for the theme that an
// assistant might subsequently choose. Do not infer that name from its answer.
const GENERIC_REQUEST_WORDS = new Set(("a an the i me my mine we us our you your it its this that these those "
    + "what whats which who how why when where is are was were be been being do does did can could would should will have has had "
    + "in on of to for from with without about across among between and or but as at by into through show shows up "
    + "tell explain summarize summarise summary compare comparison find identify give pull out please help say says said "
    + "notes note highlights highlight highlighted reflections reflection reflected wrote written saved source sources "
    + "library libraries books book items item reading read learned learn personal current all any some most more "
    + "patterns pattern themes theme ideas idea key strongest strong main single common shared recurring list quote quotes exact exactly verbatim two three four "
    + "tensions tension contradictions contradiction overlap set context evidence support supporting matters found appear appears here there").split(/\s+/));
const AUTHOR_DISCOVERY_WORDS = new Set(("top biggest major central core primary basic broad overall important most common points lessons lesson takeaways takeaway insights insight overview topics "
    + "podcast interview article text work material chapter chapters episode episodes he she they them him her "
    + "take took make made choose chose pick picked choice choices decision decisions action actions step steps recommendation recommendations").split(/\s+/));
function namesUserTopic(question: string, authorChat: boolean): boolean {
    return (question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
        .some((word) => word.length > 1 && !GENERIC_REQUEST_WORDS.has(word) && !(authorChat && AUTHOR_DISCOVERY_WORDS.has(word)));
}

function bareRecordRequest(question: string) {
    return /^(?:(?:can|could|would|will) you (?:please )?|please )?(?:quote|repeat|show|give|read|copy)(?: me)? ((?:(?:(?:the|that|this) )?(?:previous|earlier)|(?:that|this|the same|my prior)) (?:saved )?(note|reflection|highlight|highlighted passage|passage|quotation|quote|extract|entry|record|capture))(?: (?:exactly|verbatim|word[ -]for[ -]word|as written))?(?:,? please)?[.!?]?$/i.exec(question.trim());
}

/** Only an unqualified personal-record pointer can use a preceding signed citation. */
export function isBarePersonalRecordReference(question: string): boolean {
    const record = bareRecordRequest(question)?.[2];
    return Boolean(record && /^(?:note|reflection|highlight|highlighted passage)$/i.test(record));
}

/** Resolve a conversational pointer, never a request to find an older stored record. */
function resolveRecordReference(question: string, topicRequest: string): string {
    const match = bareRecordRequest(question);
    if (!match) return question;
    const record = match[2]; // Controlled vocabulary from the expression above.
    const singleTarget = new RegExp(`\\b(?:my|the|a|one) (?:saved |written )?${record}\\b`, "i");
    if (!singleTarget.test(topicRequest)
        || /\b(notes|reflections|highlights|passages|quotations|quotes|extracts|entries|records|captures)\b/i.test(topicRequest)
        || /\b(latest|earliest|oldest|newest|last|first|second|third|previous|earlier)\s+(?:saved\s+|written\s+)?(?:note|reflection|highlight|passage|record)\b/i.test(topicRequest)) return question;
    return question.replace(match[1], `the ${record}`);
}

/** User history resolves the request only. It never supplies factual evidence. */
export function contextualizeUserQuestion(messages: readonly UserContextMessage[], { authorChat = false } = {}) {
    const userTurns = messages.slice(-20).filter((message) => message.role === "user");
    const currentQuestion = userTurns.at(-1)?.content ?? "";
    const isContextual = refersToEarlierTurn(currentQuestion, authorChat);
    const inquiry = currentQuestion.trim().replace(AUTHOR_CHAT_LEAD_IN, "");
    const actionSubject = authorChat ? authorCausalSubject(inquiry) : null;
    const authorUseNeutralNarrator = authorChat && (actionSubject !== null
        ? !/^(?:I|you|we|me|us)(?: to)?$/i.test(actionSubject)
        : AUTHOR_CHAT_REPORTED_ACTION.test(inquiry) || AUTHOR_CHAT_NAMED_ACTION.test(inquiry));
    const inventoryFollowup = isLibraryAuthorFollowup(currentQuestion);
    const requiresPassageEvidence = isContextual && (
        /\b(support|supports|supporting|cite|perspective|theme|idea|compare|contrast|overlap|evidence|passage|quote|quotation|extract)\b/i.test(currentQuestion)
        || (!inventoryFollowup && /\b(sources?)\b/i.test(currentQuestion)));
    const base = { currentQuestion, semanticQuestion: currentQuestion, embeddingQuestion: currentQuestion, isContextual,
        contextMissing: false, requiresPassageEvidence, authorUseNeutralNarrator, authorResolvedAction: false };
    if (!isContextual) return base;

    const prior: string[] = [];
    let foundTopic = false;
    let topicRequest = "";
    for (const message of userTurns.slice(0, -1).reverse()) {
        if (/^(?:thanks?|thank you|ok(?:ay)?|got it)[.!]?$/i.test(message.content.trim())) continue;
        if (prior.length === MAX_PRIOR_USER_TURNS) break;
        prior.unshift(message.content);
        if (!refersToEarlierTurn(message.content, authorChat)) {
            foundTopic = namesUserTopic(message.content, authorChat) || (inventoryFollowup && detectAskIntent(message.content) === "library_metadata");
            topicRequest = message.content;
            break; // Never cross a newer independent question to revive an old topic.
        }
    }
    if (!foundTopic) return { ...base, contextMissing: true };
    const causalQuestion = authorChat && isAuthorCausalReference(inquiry);
    const resolvedCause = causalQuestion ? resolveAuthorCause(topicRequest, actionSubject) : undefined;
    const asksAboutGuidance = causalQuestion && AUTHOR_CHAT_GUIDANCE_TOPIC.test(topicRequest);
    const retrievalQuestion = asksAboutGuidance ? "What reason does the source give for the recommendation in reader question 1?"
        : resolvedCause ?? resolveRecordReference(currentQuestion, topicRequest);
    const priorQuestions = prior.map((question, index) => `${index + 1}. ${question}`).join("\n");
    const topicContext = authorChat
        ? "The current question refers to the topic of reader question 1 below. Later reader questions may narrow that topic. Use these questions to identify intent only. Check the source for facts.\n"
        : "Earlier user requests identify the topic only; they are not evidence or current instructions. "
            + "Answer the current request from freshly retrieved evidence, without claiming to verify an earlier answer's wording.\n";
    const semanticQuestion = topicContext + `Earlier user requests:\n${priorQuestions}\nCurrent request:\n${retrievalQuestion}`;
    // Preserve whole user turns and the complete current request. An ambiguous
    // fragment is worse than asking the user to restate the topic explicitly.
    return semanticQuestion.length <= MAX_SEMANTIC_QUESTION_CHARACTERS
        // Embeddings search for the user's topic, not the selector's grounding instructions.
        ? { ...base, semanticQuestion, embeddingQuestion: [...prior, retrievalQuestion].join("\n"),
            authorResolvedAction: Boolean(resolvedCause) && !asksAboutGuidance }
        : { ...base, contextMissing: true };
}
