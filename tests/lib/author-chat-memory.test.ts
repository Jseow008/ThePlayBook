import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorDiscussion, authorTurnMemory } from "@/lib/server/author-chat-memory";
import { authorTurnToken, CORE_ARGUMENT, FOLLOW_UP_ACTIONS, STARTER_PROMPTS } from "@/lib/author-chat-suggestions";
import { regressions } from "../../docs/evidence/author-chat-skeptic-local-20270102.json";
import { cases as examples } from "../../docs/evidence/author-chat-examples-local-20270102.json";
import videoObjection from "../../docs/evidence/author-chat-objection-local-20270102.json";

const user = (content: string) => ({ role: "user" as const, content });
const assistant = (content: string) => ({ role: "assistant" as const, content });
const source = {
    userId: "member", contentId: "a", title: "Focus", author: "Ava Chen", type: "book",
    credits: [{ name: "Ava Chen", role: "author", position: 0, is_default_speaker: true }],
    segments: [{ id: "first", title: "Attention", markdown_body: "Attention is limited.", order_index: 0 }],
};
const start = user(CORE_ARGUMENT);
const previous = assistant("Focus protects attention.");
const action = user(FOLLOW_UP_ACTIONS[2].prompt);
const turns = [start, previous, action];
const finish = { type: "finish", finishReason: "stop" };
function delivered() {
    const memory = authorTurnMemory(source, [start]);
    memory?.capture({ type: "text-delta", text: "Focus " });
    memory?.capture({ type: "text-delta", text: "protects attention." });
    return memory?.capture(finish);
}

describe("Author Chat reply continuity", () => {
    beforeEach(() => { vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "k".repeat(32)); });
    afterEach(() => { vi.unstubAllEnvs(); });

    it("binds an intact response to the reader, source, credits, revision and question", () => {
        const metadata = delivered();
        expect(authorTurnToken(metadata)).toBeTruthy();
        expect(authorTurnMemory(source, turns, metadata)?.previous).toEqual({
            question: start.content, answer: previous.content,
        });
        for (const change of [
            { userId: "other" }, { userId: null }, { contentId: "b" }, { savedReplyId: "other" },
            { credits: [{ ...source.credits[0], name: "Someone Else" }] },
            { segments: [{ ...source.segments[0], markdown_body: "A revised source." }] },
        ]) expect(authorTurnMemory({ ...source, ...change }, turns, metadata)?.previous).toBeUndefined();
        for (const history of [
            [user("Other question"), previous, action], [start, assistant("Invented position"), action],
            [user("Inserted topic"), assistant("Extra context"), ...turns], [start, action],
        ]) expect(authorTurnMemory(source, history, metadata)?.previous).toBeUndefined();
    });

    it("never accepts a missing, malformed, unsigned or expired-key turn", () => {
        const metadata = delivered();
        for (const value of [null, {}, { authorChatTurn: "x" }, { authorChatTurn: "x".repeat(43) }]) {
            expect(authorTurnMemory(source, turns, value)?.previous).toBeUndefined();
        }
        vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "r".repeat(32));
        expect(authorTurnMemory(source, turns, metadata)?.previous).toBeUndefined();
        vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "");
        expect(authorTurnMemory(source, turns, metadata)).toBeUndefined();
    });

    const skeptic = user(STARTER_PROMPTS[1]);
    const objection = "A skeptic might say that demand is weak. They could also question whether the product helps.";
    const reason = "Customers might renew only because cancelling takes effort.";
    const defence = "My response is that the products reinforce one another.";
    const full = [objection, reason, defence].join(" ");
    function replay(answer: string, request = action, opening = skeptic, savedReplyId?: string) {
        const scope = { ...source, savedReplyId };
        const turn = authorTurnMemory(scope, [opening])!;
        turn.capture({ type: "text-delta", text: answer });
        const metadata = turn.capture(finish);
        const history = [opening, assistant(answer), request];
        return { scope, metadata, history, previous: authorTurnMemory(scope, history, metadata)?.previous };
    }

    it.each([...regressions, { label: "indirect objection", ...videoObjection }])("preserves the verified objection from the $label ($title)",
        ({ question, previousAnswer, writerExcerpt, followUp }) => {
            expect(question).toBe(skeptic.content);
            expect(followUp).toBe(action.content);
            const { previous, history } = replay(previousAnswer, user(followUp), user(question));
            expect(previous?.answer).toBe(writerExcerpt);
            expect(previousAnswer).toContain(writerExcerpt);
            expect(writerExcerpt).not.toBe(previousAnswer);
            expect(history[1].content).toBe(previousAnswer);
        });

    const example = FOLLOW_UP_ACTIONS[1];
    it.each(examples)("anchors the example to $label without editing history", ({ question, previousAnswer, followUp, writerExcerpt }) => {
        const opening = user(question);
        expect(followUp).toBe(example.prompt);
        for (const request of [user(followUp), user(example.label)]) {
            const { previous, history, scope, metadata } = replay(previousAnswer, request, opening);
            expect(previous).toEqual({ question, answer: writerExcerpt });
            expect(history[1].content).toBe(previousAnswer);
            expect(previousAnswer).toContain(writerExcerpt);
            const modified = assistant(previousAnswer.slice(1));
            expect(authorTurnMemory(scope, [opening, modified, request], metadata)?.previous).toBeUndefined();
        }
    });

    it.each([
        "This matters more than it seems at first.",
        "Afterward, ask a colleague to review your findings.",
        "Then share the results with your team.",
        "They tell us very little about the real problem.",
        "It depends on the work.",
        "A different opinion.",
        "The source does not tell us whether it works for everyone.",
        "One more thing to consider is",
        "2. The second option is much harder to evaluate in practice.",
    ])("preserves the context for a dependent or incomplete ending (%s)", ending => {
        const text = "A meeting needs a purpose.\n\nSet the deadline first. " + ending;
        expect(replay(text, user(example.prompt)).previous?.answer).toBe(text);
    });

    it("does not narrow saved, free-form or other requests to an example", () => {
        const text = "A meeting needs a purpose.\n\nSet the deadline first. Allow time for everyone to review the plan.";
        const request = user(example.prompt);
        expect(replay(text, request, skeptic, "saved").previous?.answer).toBe(text);
        expect(replay(text, request, user("What are the two options?")).previous?.answer).toBe(text);
        expect(replay(text, user(example.label + " about my deadline.")).previous?.answer).toBe(text);
        expect(replay(text, user("Go deeper")).previous?.answer).toBe(text);
    });

    it.each([action.content, "What’s the counterargument?", "What is the counter argument?"])(
        "retains the objection and its supporting reason for %s", question => {
            const { previous, history } = replay(full, user(question));
            expect(previous).toEqual({ question: skeptic.content, answer: objection + " " + reason });
            expect(history[1].content).toBe(full);
        });

    it("verifies even the omitted part of the answer and signs subsequent turns over the full history", () => {
        const { scope, metadata, history } = replay(full);
        const edited = [skeptic, assistant(full.replace(defence, "I made a different claim.")), action];
        expect(authorTurnMemory(scope, edited, metadata)?.previous).toBeUndefined();
        const next = authorTurnMemory(scope, history)!;
        const reply = assistant("Complementary products can create real value.");
        next.capture({ type: "text-delta", text: reply.content });
        const proof = next.capture(finish);
        expect(authorTurnMemory(scope, [...history, reply, action], proof)?.previous?.answer).toBe(reply.content);
        expect(authorTurnMemory(scope, [...edited, reply, action], proof)?.previous).toBeUndefined();
    });

    it("stops before the author's explanation even when it mentions the skeptic again", () => {
        const answer = objection + "\n\nThe skeptic may reject the evidence. I still disagree.";
        expect(replay(answer).previous?.answer).toBe(objection);
        expect(replay(objection + " The source presents evidence.").previous?.answer).toBe(objection);
    });

    it.each([
        "One response would be that the service creates value.",
        "The interviewer’s reply is that the service creates value.",
        "Her answer is that the service creates value.",
        "A possible defence is that the service creates value.",
    ])("keeps an explicit switch of sides out of the objection (%s)", response => {
        const answer = objection + " " + response;
        expect(replay(answer).previous?.answer).toBe(objection);
        expect(replay(answer, user("Go deeper")).previous?.answer).toBe(answer);
    });

    it("preserves a reason about unanswered questions", () => {
        const criticism = objection + " Customers still have no clear answer about renewal costs.";
        expect(replay(criticism + " " + defence).previous?.answer).toBe(criticism);
    });

    it("keeps the most recent objection and its reason together when several positions were discussed", () => {
        const earlier = "A cautious sceptic would reasonably ask whether the schedule is realistic.";
        const concern = "They could also challenge the cost. More meetings could leave less time for writing.";
        const answer = earlier + "\n\n" + concern + " I see a different tradeoff.";
        expect(replay(answer).previous?.answer).toBe(concern);
        expect(replay(earlier + "\n\nThey might also ask how it scales. I disagree.").previous?.answer)
            .toBe(earlier + "\n\nThey might also ask how it scales.");
    });

    it("distinguishes the skeptic's position from the author's disputed claim", () => {
        const position = "A skeptic might argue that colleagues can solve problems remotely without an office.";
        const target = "A skeptic might also challenge my claim that colleagues need an office.";
        const text = position + "\n\n" + target + " Those are fair objections.";
        const { previous, history, metadata, scope } = replay(text);
        expect(previous?.answer).toBe(position);
        expect(replay(text, user("Go deeper")).previous?.answer).toBe(text);
        const edited = assistant(text.replace("need", "prefer"));
        expect(authorTurnMemory(scope, [history[0], edited, action], metadata)?.previous).toBeUndefined();
    });

    it("does not link topics using only common words", () => {
        const text = "A skeptic would argue that their policy could cause delays.\n\n"
            + "A skeptic might question my claim that their budget could stretch further.";
        expect(replay(text).previous?.answer).toBe(text);
    });

    it.each([
        "A skeptic might also challenge my claim about the cost of a subscription.",
        "A skeptic might also question my claim that office furniture is affordable.",
        "A skeptic might challenge my claim that colleagues need an office because travel is expensive.",
        "A skeptic might challenge my claim that colleagues need an office. Travel costs time.",
        "A skeptic might say that colleagues are happier outside the office.",
    ])("retains new topics, reasons and independent positions (%s)", next => {
        const position = "A skeptic might argue that colleagues can solve problems remotely without an office.";
        const text = position + "\n\n" + next;
        expect(replay(text).previous?.answer).toContain(next);
    });

    it.each(["They would", "They'd", "They’d"])("preserves a later objection introduced with %s", subject => {
        const challenge = `${subject} also question the schedule. Deadlines can slip when work is interrupted.`;
        const answer = "A skeptic would challenge the price. It could be too high.\n\n" + challenge + " I disagree.";
        expect(replay(answer).previous?.answer).toBe(challenge);
        const unrelated = "They’d already finished testing. We still have questions.";
        expect(replay(unrelated).previous?.answer).toBe(unrelated);
    });

    it("only narrows the immediately preceding verified skeptic reply for a bare counterargument", () => {
        for (const request of [FOLLOW_UP_ACTIONS[0].prompt, FOLLOW_UP_ACTIONS[1].prompt,
            action.content + " What evidence supports the conclusion?", "What would you do next?"]) {
            expect(replay(full, user(request)).previous?.answer).toBe(full);
        }
        expect(replay(full, action, start).previous?.answer).toBe(full);
        expect(replay(full, action, skeptic, "saved").previous?.answer).toBe(full);
        for (const text of ["They might ask about cost. My answer is that price matters.",
            "A skeptic might say:\n\nThe price is too high.", "The work presents two views. Here is a summary."]) {
            expect(replay(text).previous?.answer).toBe(text);
        }
    });

    it.each(["abort", "error", "length", "empty"])("cannot sign an incomplete answer (%s)", reason => {
        const memory = authorTurnMemory(source, [start])!;
        if (reason !== "empty") memory.capture({ type: "text-delta", text: "Partial" });
        if (reason === "abort" || reason === "error") memory.capture({ type: reason });
        expect(memory.capture({ type: "finish", finishReason: reason === "length" ? "length" : "stop" })).toBeUndefined();
    });
});

describe("Author Chat discussion scope", () => {
    it("pins the shipped 4 × 3 controls independently of the generated test matrix", () => {
        expect(STARTER_PROMPTS).toEqual(["What's the core argument?", "What would a skeptic say?",
            "How can I apply this in real life?", "Which idea matters most?"]);
        expect(FOLLOW_UP_ACTIONS.map(a => [a.label, a.prompt])).toEqual([
            ["Go deeper", "Go deeper on your last point and explain why it matters."],
            ["Give me an example", "Give me a concrete real-world example of your last point."],
            ["What's the counterargument?", "What's the strongest counterargument to your last point?"],
        ]);
    });

    it.each(["What’s the counterargument?", "what is the counter argument", "Give me an example", "Go deeper"])(
        "handles the typed control %s like a click", text => {
            expect(authorDiscussion([start, previous, user(text)], false)).toMatchObject({
                guided: true, needsPrevious: true, topic: [start],
            });
        });

    it.each(["How can I apply that idea?", "How do we use this principle?", "How should I apply it in practice?"])(
        "grounds a bare application in the previous point (%s)", question => {
            const result = authorDiscussion([user("Which idea matters most?"), previous, user(question)], false);
            expect(result).toMatchObject({ guided: true, needsPrevious: true, wholeWork: true,
                questionContext: { semanticQuestion: CORE_ARGUMENT } });
        });

    it.each(["How can I apply that idea to my team?", "How can I apply that idea? When did you try it?",
        "How do I use this principle in the 2021 case?"])(
        "keeps every new constraint on an application (%s)", question => {
            const result = authorDiscussion([user("Which idea matters most?"), previous, user(question)], false);
            expect(result).toMatchObject({ guided: false, needsPrevious: true, wholeWork: false,
                questionContext: { currentQuestion: question, contextMissing: false } });
            expect(result.questionContext.semanticQuestion).toContain(question);
        });

    it("uses the newest substantive question across repeated actions and never absorbs a new fact", () => {
        const topic = [...turns, assistant("Objection"), user("What is attention residue?")];
        const series = [...topic, previous, action, assistant("Response"), user("Go deeper")];
        const result = authorDiscussion(series, false);
        expect(result.topic).toEqual([start, previous, topic.at(-1)]);
        expect(result.questionContext.semanticQuestion).toBe("What is attention residue?");
        const date = "What's the counterargument? Who published it in 2017?";
        const changed = authorDiscussion([...series, assistant("More"), user(date)], false);
        expect(changed.guided).toBe(false);
        expect(changed.questionContext.currentQuestion).toBe(date);
    });

    it("keeps a typed follow-up on topic even after more than three consecutive actions", () => {
        const asked = user("What is attention residue?");
        const after = [asked, previous, ...Array.from({ length: 4 }, () => [action, assistant("Objection")]).flat()];
        const result = authorDiscussion([...after, user("Why does that matter?")], false);
        expect(result).toMatchObject({ guided: false, wholeWork: false, questionContext: { contextMissing: false } });
        expect(result.questionContext.semanticQuestion).toContain(asked.content);
        expect(result.questionContext.semanticQuestion).not.toContain(action.content);
    });

    it("keeps saved exchanges and passage chats separate from whole-work starters", () => {
        expect(authorDiscussion([user(STARTER_PROMPTS[2])], false, "What is attention residue?").guided).toBe(false);
        expect(authorDiscussion(turns, true)).toMatchObject({ guided: false, needsPrevious: false, topic: turns });
        expect(authorDiscussion([action], false).questionContext.contextMissing).toBe(true);
    });
});
