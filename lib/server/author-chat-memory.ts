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
    const prior = messages.at(-2);
    const question = messages.at(-3);
    const verified = token && prior?.role === "assistant" && question?.role === "user"
        && timingSafeEqual(Buffer.from(sign(messages.slice(0, -1))), Buffer.from(token));
    let text = "";
    let failed = false;
    return {
        previous: verified ? { question: question.content, answer: prior.content } : undefined,
        capture(part: { type: string; text?: string; finishReason?: string }) {
            if (part.type === "error" || part.type === "abort") failed = true;
            if (part.type === "text-delta" && part.text) text += part.text;
            if (failed || part.type !== "finish" || part.finishReason !== "stop" || !text.trim()) return;
            return { authorChatTurn: sign([...messages, { role: "assistant", content: text.trim() }]) };
        },
    };
}
