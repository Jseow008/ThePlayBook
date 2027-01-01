import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { authorTurnToken, CORE_ARGUMENT, FOLLOW_UP_ACTIONS, STARTER_PROMPTS } from "@/lib/author-chat-suggestions";
import type { SpeakerCredit } from "@/lib/content-contributors";
import { contextualizeUserQuestion } from "./retrieval-user-context";

type Turn = { role: "user" | "assistant"; content: string };

function controlText(text: string) {
    return text.toLowerCase().replaceAll("’", "'").replace(/\bwhat's\b/g, "what is").replace(/[\s?.!-]/g, "");
}
const actions = new Set(FOLLOW_UP_ACTIONS.flatMap(action => [controlText(action.prompt), controlText(action.label)]));
const starters = new Set(STARTER_PROMPTS.map(controlText));
const skepticQuestion = controlText(STARTER_PROMPTS[1]);
const applicationQuestion = controlText(STARTER_PROMPTS[2]);
const example = new Set([FOLLOW_UP_ACTIONS[1].prompt, FOLLOW_UP_ACTIONS[1].label].map(controlText));
const counterargument = new Set([FOLLOW_UP_ACTIONS[2].prompt, FOLLOW_UP_ACTIONS[2].label].map(controlText));
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

// "Give me an example" asks for the last point. Keep the complete answer
// when the ending is a fragment, a list item or needs its antecedent.
function exampleExcerpt(answer: string) {
    const paragraphs = answer.trim().split(/\n\s*\n/);
    const paragraph = paragraphs.at(-1);
    if (!paragraph || paragraphs.length < 2 || /\n|(?:^|\s)\d+[.)]\s/.test(paragraph)) return;
    const parts = Array.from(sentences.segment(paragraph), ({ segment }) => segment.trim());
    const point = parts.pop();
    if (!point || !parts.length || !/^\p{Lu}.*[.!?]$/u.test(point) || point.split(/\s+/).length < 6
        || /^(?:it|they|this|these|that|those|and|but|then|afterwards?|later|the source does not)\b/i.test(point)) return;
    return point;
}

// A skeptic reply can end with the author's own defence. A counterargument
// to that defence would just repeat the objection. Only narrow the writer's
// context when the previous turn explicitly gives the skeptic a voice.
const objection = /^(?:(?:a|the) (?:[\p{L}-]+ )?s[ck]eptic|s[ck]eptics|(they))\s+(?:would|could|might|may)\s+(?:(?:also|further|[a-z]+ly)\s+)?(?:say|argue|ask|object|question|challenge|point out|suggest|contend|respond|counter|note|wonder)\b/iu;
const narrator = /^(?:I|my|we|our|that|those|this|the (?:source|text|book|passage|author|speaker|account))\b/i;
// A reply can be attributed to any person or work. It changes sides even
// when the same paragraph continues and there is no first-person marker.
const explicitReply = /\b(?:answer|response|reply|rebuttal|defen[cs]e)\s+(?:is|would be)\s+that\b/i;

// "A skeptic would challenge my claim that ..." names the author's position.
// If the skeptic just argued the same issue, retain their argument instead.
// A new reason, topic or speaker needs the ordinary conversation context.
function statedObjection(answer: string, excerpt: string) {
    const paragraphs = excerpt.split(/\n\s*\n/);
    if (paragraphs.length !== 2 || !answer.startsWith(excerpt)) return;
    const [position, target] = paragraphs;
    const lead = objection.exec(target)?.[0];
    if (!lead || !/\b(?:challenge|question)$/i.test(lead)) return;
    const claim = target.slice(lead.length).trim();
    if (!/^(?:my|our)\s/i.test(claim) || /[.!?]\s|\b(?:because|since|but|yet|instead)\b/i.test(claim)) return;

    const terms = (text: string) => new Set((text.toLowerCase().match(/[\p{L}]{5,}/gu) ?? [])
        .filter(word => !/^(?:about|claim|could|might|other|should|their|there|these|those|where|which|would)$/u.test(word)));
    const reasons: string[] = [];
    for (const { segment } of sentences.segment(position)) {
        const speaker = objection.exec(segment.trim());
        if (!speaker || (speaker[1] && !reasons.length) || !/\b(?:say|argue|contend)$/i.test(speaker[0])) return;
        reasons.push(segment.trim().slice(speaker[0].length));
    }
    const words = terms(reasons.join(" "));
    const shared = (text: string) => [...terms(text)].filter(term => words.has(term)).length;
    // Require overlap in the disputed claim itself and a second shared term
    // in its paragraph, which may also describe the scope of the dispute.
    const topic = answer.slice(excerpt.length - claim.length).split(/\n\s*\n/, 1)[0];
    if (shared(claim) > 0 && shared(topic) >= 2) return position;
}

function discussionExcerpt(question: string, answer: string, followUp: string) {
    if (controlText(question) !== skepticQuestion || !counterargument.has(controlText(followUp))) return answer;
    let start = 0;
    let end = 0;
    let canIncludeReason = false;
    for (const { segment, index } of sentences.segment(answer)) {
        const sentence = segment.trim();
        // Normalize the auxiliary for recognition only. Slice the original reply.
        const attributed = objection.exec(sentence.replace(/^they['’]d\s+/i, "They would "));
        if (attributed && (!attributed[1] || end) && /[.!?][”"’')*]*$/.test(sentence)) {
            // A question on its own can depend on an earlier paragraph.
            start = 0;
            end = index + segment.length;
            canIncludeReason = !segment.includes("\n");
        } else if (canIncludeReason) {
            // When the reason follows, keep the objection and reason together
            // without introducing a second, competing argument.
            if (sentence && !narrator.test(sentence) && !explicitReply.test(sentence)) {
                start = answer.lastIndexOf("\n", index - 1) + 1;
                end = index + segment.length;
            }
            canIncludeReason = false;
        }
    }
    if (!end) return answer;
    const excerpt = answer.slice(start, end).trim();
    return statedObjection(answer, excerpt) ?? excerpt;
}

// A bare application of the previous point is an operation on it. An
// additional situation, person, date or other premise needs its own check.
const applyPrevious = /^how (?:can|could|do|should|would) (?:i|we) (?:apply|use) (?:it|(?:this|that)(?: (?:idea|point|lesson|principle|advice))?)(?: in (?:real life|practice))?[?.!]*$/i;

/**
 * A guided discussion has one source question and a succession of operations
 * on the previous reply. Only requests with no new subject can inherit that question.
 * An independently typed factual request always has to establish its own case.
 */
export function authorDiscussion(messages: Turn[], passage: boolean, savedQuestion?: string) {
    const isAction = (i: number) => !passage && i >= 2 && messages[i]?.role === "user"
        && messages[i - 1].role === "assistant" && messages[i - 2].role === "user"
        && (actions.has(controlText(messages[i].content)) || applyPrevious.test(messages[i].content));
    let end = messages.length;
    while (isAction(end - 1)) end -= 2;
    const followUp = end < messages.length;
    // Intermediate clicks do not consume the limited number of earlier
    // reader questions available to resolve a later free-text reference.
    const topic = messages.slice(0, end).filter((turn, i) => !isAction(turn.role === "user" ? i : i - 1));
    const direct = contextualizeUserQuestion(savedQuestion
        ? [{ role: "user" as const, content: savedQuestion }, ...topic] : topic, { authorChat: true });
    const work = !passage && !savedQuestion && topic[0].role === "user" && starters.has(controlText(topic[0].content));
    const starter = work && topic.length === 1;
    const resumeWork = work && !starter && direct.contextMissing;
    // Resolve "this" against the work in the opener. Keep the current
    // question intact for later typed follow-ups, including factual checks.
    const questionContext = starter || resumeWork
        ? contextualizeUserQuestion([{ role: "user", content: CORE_ARGUMENT }, ...topic.slice(1)], { authorChat: true })
        : direct;
    return { topic, questionContext, needsPrevious: followUp || resumeWork, guided: starter || followUp, wholeWork: starter };
}

/**
 * Authenticate the exchange, not the truth of its claims. Only completed
 * full-work replies get a token. No transcript or key leaves the server in it.
 */
export function authorTurnMemory(scope: {
    userId: string | null; contentId: string; savedReplyId?: string;
    title: string; author: string | null; type: string; credits: readonly SpeakerCredit[];
    segments: readonly { id: string; title: string | null; markdown_body: string; order_index: number }[];
}, messages: readonly Turn[], metadata?: unknown) {
    const secret = process.env.ACCOUNT_DATA_CURSOR_SECRET;
    if (!secret || secret.length < 32) return;
    const source = JSON.stringify({ ...scope,
        credits: scope.credits.map(c => [c.name, c.role, c.position, c.is_default_speaker]),
        segments: scope.segments.map(s => [s.id, s.title, s.markdown_body, s.order_index]),
    });
    const sign = (turns: readonly Turn[]) => createHmac("sha256", secret)
        .update("netflux:author-chat:turn:v1\0").update(source).update("\0")
        .update(JSON.stringify(turns.map(turn => [turn.role, turn.content]))).digest("base64url");
    const token = authorTurnToken(metadata);
    const current = messages.at(-1);
    const prior = messages.at(-2);
    const question = messages.at(-3);
    const verified = token && current?.role === "user" && prior?.role === "assistant" && question?.role === "user"
        && timingSafeEqual(Buffer.from(sign(messages.slice(0, -1))), Buffer.from(token));
    const examplePoint = verified && !scope.savedReplyId && example.has(controlText(current.content))
        && starters.has(controlText(question.content)) ? exampleExcerpt(prior.content) : undefined;
    let text = "";
    let failed = false;
    return {
        // Verify the complete transcript first. Only the writer sees an excerpt.
        // Only an application asks how to carry out a particular practice.
        // Whole-work ideas may be illustrated far from their introduction.
        examplePoint: verified && controlText(question.content) === applicationQuestion ? examplePoint : undefined,
        previous: verified ? {
            question: question.content,
            answer: scope.savedReplyId ? prior.content
                : examplePoint ?? discussionExcerpt(question.content, prior.content, current.content),
        } : undefined,
        capture(part: { type: string; text?: string; finishReason?: string }) {
            if (part.type === "error" || part.type === "abort") failed = true;
            if (part.type === "text-delta" && part.text) text += part.text;
            if (failed || part.type !== "finish" || part.finishReason !== "stop" || !text.trim()) return;
            return { authorChatTurn: sign([...messages, { role: "assistant", content: text.trim() }]) };
        },
    };
}
