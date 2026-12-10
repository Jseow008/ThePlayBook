import { describe, expect, it } from "vitest";
import { contextualizeUserQuestion } from "@/lib/server/retrieval-user-context";

const user = (content: string) => ({ role: "user" as const, content });
const assistant = (content: string) => ({ role: "assistant" as const, content });
const supporting = "Which specific notes best support your last answer? Cite them clearly.";

describe("bounded user context for fresh evidence retrieval", () => {
    it("carries the named user topic into a supporting-evidence follow-up without assistant text", () => {
        const result = contextualizeUserQuestion([user("What do my notes say about sleep deprivation?"), assistant("SECRET_UNAVAILABLE_FACT"), user(supporting)]);
        expect(result).toMatchObject({ currentQuestion: supporting, isContextual: true, contextMissing: false, requiresPassageEvidence: true });
        expect(result.semanticQuestion).toContain("sleep deprivation");
        expect(result.semanticQuestion).toContain(`Current request:\n${supporting}`);
        expect(result.semanticQuestion).not.toContain("SECRET_UNAVAILABLE_FACT");
    });
    it("retains the original topic through two follow-ups beyond the former four-message window", () => {
        const result = contextualizeUserQuestion([user("Explain my reflections about public speaking anxiety."), assistant("first answer"),
            user(supporting), assistant("second answer"), user("Show me a contrasting perspective from another saved source, if one exists.")]);
        expect(result.contextMissing).toBe(false);
        expect(result.semanticQuestion).toContain("public speaking anxiety");
        expect(result.semanticQuestion).toContain(supporting);
        expect(result.semanticQuestion).not.toContain("first answer");
    });
    it.each(["Compare sleep deprivation and exercise.", "Show another perspective on leadership.", "  Quote my reflection about attention exactly.  "])
        ("leaves a fresh self-contained question unchanged: %s", (question) => {
            const result = contextualizeUserQuestion([user("Explain memories about debt."), assistant("SECRET_OLD_ANSWER"), user(question)]);
            expect(result).toMatchObject({ semanticQuestion: question, currentQuestion: question, isContextual: false, contextMissing: false });
            expect(result.semanticQuestion).not.toContain("debt");
        });
    it("keeps an earlier quote request in topic context without changing the current action", () => {
        const result = contextualizeUserQuestion([user("Quote my reflection about attention exactly."), assistant("stored quote"), user("Summarize that idea.")]);
        expect(result).toMatchObject({ currentQuestion: "Summarize that idea.", contextMissing: false });
        expect(result.semanticQuestion).toContain("Quote my reflection about attention exactly.");
    });
    it.each(["What patterns show up across these notes?", "What themes show up across my saved items?", "What tensions or contradictions appear here?"])
        ("asks for the missing theme instead of reading it from an assistant answer: %s", (question) => {
            const result = contextualizeUserQuestion([user(question), assistant("The main theme is SECRET_ASSISTANT_TOPIC."), user(supporting)]);
            expect(result.contextMissing).toBe(true);
            expect(result.semanticQuestion).not.toContain("SECRET_ASSISTANT_TOPIC");
        });
    it("asks for clarification without a prior topic or when a newer broad question supersedes it", () => {
        expect(contextualizeUserQuestion([user(supporting)]).contextMissing).toBe(true);
        expect(contextualizeUserQuestion([user("Explain attention."), assistant("old"), user("What themes show up across my saved items?"), assistant("new"), user(supporting)]).contextMissing).toBe(true);
    });
    it("never clips a long prior question or exceeds the 2000-character combined limit", () => {
        const result = contextualizeUserQuestion([user("attention ".repeat(190)), assistant("answer"), user(supporting)]);
        expect(result.contextMissing).toBe(true);
        expect(result.semanticQuestion.length).toBeLessThanOrEqual(2_000);
    });
    it("bounds inherited turns and asks again instead of reaching through an unlimited follow-up chain", () => {
        const result = contextualizeUserQuestion([user("Explain attention."), user("Tell me more."), user("Expand on that."), user("How so?"), user(supporting)]);
        expect(result.contextMissing).toBe(true);
    });
});

describe("Author Chat follow-ups with an implicit reference", () => {
    const topic = "Why does success make it harder to keep learning?";
    const followUp = "How does that show up after a big win?";
    const options = { authorChat: true };

    it("keeps an explicit definition as the topic of a subsequent Author Chat question", () => {
        const definition = "What does it mean to remain a student?";
        expect(contextualizeUserQuestion([user(definition)], options)).toMatchObject({
            semanticQuestion: definition, isContextual: false, contextMissing: false,
        });
        expect(contextualizeUserQuestion([user(definition), user(followUp)], options)).toMatchObject({
            semanticQuestion: expect.stringContaining(definition), isContextual: true, contextMissing: false,
        });
        expect(contextualizeUserQuestion([user("What does it mean to do that?")], options).contextMissing).toBe(true);
    });

    it.each([
        "How is that supposed to benefit citizens?",
        "What can that make possible for the group?",
        "How was that intended to help volunteers?",
    ])("keeps the active topic in %s", (question) => {
        const result = contextualizeUserQuestion([user(topic), user(question)], options);
        expect(result).toMatchObject({ isContextual: true, contextMissing: false });
        expect(result.semanticQuestion).toContain(topic);
        expect(result.semanticQuestion).toContain(question);
    });

    it.each([
        followUp,
        "What would that look like after a promotion?",
        "How would that play out for a new manager?",
        "Why does that matter after a big win?",
        "How does that apply to a team that just won?",
        "Could you explain how that works after you start winning?",
        "How might that play out after another victory?",
        "Why would that matter the next time I succeed?",
        "Please tell me what that means in practice.",
        "How could you use that if your job changed?",
        "Can you explain how it helps once the results arrive?",
        "How could you explain why that matters to a new manager?",
        "Could you show me how this might apply to a person who just won?",
        "How does it help participants who hesitate to raise their hands?",
        "Why would that support a new reader?",
        "What was the exact phrase you used for that in your July 19 diary?",
        "What exact words did you write for that in your letter?",
        "Could you show me how this might look after a second promotion?",
        "Why did he do that?",
        "Why did they do that?",
        "Why did you choose that?",
        "Why would someone do that?",
        "Why did Alex Hutchinson choose that?",
        "Why did she make that choice?",
        "What made her take that?",
        "What prompted that decision?",
    ])("uses the earlier topic only in Author Chat: %s", (question) => {
        const history = [user(topic), assistant("An unsupported account of the win."), user(question)];
        const result = contextualizeUserQuestion(history, options);
        expect(result).toMatchObject({ isContextual: true, contextMissing: false, currentQuestion: question });
        expect(result.semanticQuestion).toContain(topic);
        expect(result.semanticQuestion).toContain("the topic of reader question 1");
        expect(result.semanticQuestion).not.toContain("An unsupported account of the win.");
        expect(contextualizeUserQuestion(history)).toMatchObject({ isContextual: false, semanticQuestion: question });
    });

    it("finds the latest named topic through a chain of follow-ups", () => {
        const newerTopic = "What distinguishes confidence from self-promotion?";
        const history = [user(topic), user(newerTopic), user(followUp), user("Why does that matter in practice?")];
        const result = contextualizeUserQuestion(history, options);
        expect(result.contextMissing).toBe(false);
        expect(result.semanticQuestion).toContain(newerTopic);
        expect(result.semanticQuestion).toContain(followUp);
        expect(result.semanticQuestion).not.toContain(topic);
    });

    it.each(["What are the main themes?", "What are the top ideas?", "What are the most important takeaways from this podcast?", "What are the broad themes?", "What are the top insights in this work?"])("asks for a topic after a generic request: %s", (request) => {
        const history = [user(topic), user(request), assistant(topic), user(followUp)];
        const result = contextualizeUserQuestion(history, options);
        expect(result).toMatchObject({ isContextual: true, contextMissing: true, semanticQuestion: followUp });
    });

    it.each([
        { history: [] },
        { history: [user("What choice did he make?"), assistant("He moved the ledger.")] },
    ])("asks for an action when a why follow-up has no named topic", ({ history }) => {
        const question = "Why did he do that?";
        expect(contextualizeUserQuestion([...history, user(question)], options))
            .toMatchObject({ isContextual: true, contextMissing: true, semanticQuestion: question });
    });

    it("resolves the purpose of a recommendation without assuming a personal event", () => {
        const anchor = "How does the author suggest reintroducing apps after the digital declutter?";
        const question = "What prompted that decision?";
        const result = contextualizeUserQuestion([user(anchor), user(question)], options);
        const resolved = "What reason does the source give for the recommendation in reader question 1?";
        expect(result.currentQuestion).toBe(question);
        expect(result.semanticQuestion).toContain(anchor);
        expect(result.semanticQuestion.endsWith(resolved)).toBe(true);
        expect(result.embeddingQuestion).toBe(`${anchor}\n${resolved}`);
    });

    it.each([
        ["Why did they do that?", true],
        ["What made her choose that?", true],
        ["Why did you choose that?", false],
        ["What prompted you to do that?", false],
    ])("preserves the actor perspective in an Author Chat follow-up: %s", (question, neutral) => {
        expect(contextualizeUserQuestion([user("What choice was made about running in the relay?"), user(question)], options))
            .toMatchObject({ contextMissing: false, authorUseNeutralNarrator: neutral });
    });

    it.each([
        ["What was the relay team’s reason for testing runner positions with the wind meters?", "What made the relay team choose that?",
            "What reason does the source give for testing runner positions with the wind meters?"],
        ["Where did Lila North move the coaching sessions?", "What prompted her to do that?",
            "What reason does the source give for Lila North’s choice of location in reader question 1?"],
        ["When did Lila North move the coaching sessions?", "What prompted her to do that?",
            "What reason does the source give for Lila North’s timing in reader question 1?"],
        ["What do you recommend for difficult team decisions?", "Why did you choose that meeting setup?",
            "What reason does the source give for the recommendation in reader question 1?"],
    ])("resolves the question to the reported action or recommendation: %s", (anchor, question, resolved) => {
        const result = contextualizeUserQuestion([user(anchor), user(question)], options);
        expect(result).toMatchObject({ contextMissing: false, currentQuestion: question, embeddingQuestion: `${anchor}\n${resolved}` });
        expect(result.semanticQuestion.endsWith(resolved)).toBe(true);
    });

    it("does not resolve a new named actor to the prior actor’s event", () => {
        const question = "Why did Tess Vale do that?";
        const result = contextualizeUserQuestion([user("Where did Lila North move the coaching sessions?"), user(question)], options);
        expect(result.semanticQuestion.endsWith(question)).toBe(true);
    });

    it.each([
        "Why do you argue that confidence requires competence?",
        "Why did you choose that method for organizing notes?",
        "How does this work affect leadership training?",
        "How might this work help a first-time manager?",
        "What does that example about the Roman army illustrate?",
        "What was the exact phrase you used for earned confidence?",
        "What are the biggest lessons about this topic: competence and self-promotion?",
    ])("keeps an independent question separate from the previous topic: %s", (question) => {
        const result = contextualizeUserQuestion([user(topic), user(question)], options);
        expect(result).toMatchObject({ isContextual: false, contextMissing: false, semanticQuestion: question });
    });

    it("keeps explicitly requested history when a question also names a new subject", () => {
        for (const question of [
            "Compare the earlier answer with this topic: confidence as demonstrated competence.",
            "How does that contrast with this topic: confidence as demonstrated competence?",
        ]) {
            const result = contextualizeUserQuestion([user(topic), user(question)], options);
            expect(result).toMatchObject({ isContextual: true, contextMissing: false, currentQuestion: question });
            expect(result.semanticQuestion).toContain(topic);
        }
    });
});

it.each(['Quote that reflection exactly.', 'Quote the previous note verbatim.', 'Show this highlighted passage.'])('resolves a personal-record follow-up from user topic only: %s', question => {
    const result = contextualizeUserQuestion([user('What did I write about my phone and bedtime reading?'), assistant('UNTRUSTED_INVENTED_WORDING'), user(question)]);
    expect(result.contextMissing).toBe(false);
    expect(result.semanticQuestion).toContain('phone and bedtime reading');
    expect(result.semanticQuestion).not.toContain('UNTRUSTED_INVENTED_WORDING');
});
it('does not revive an old topic across a new personal-record search', () => {
    const result = contextualizeUserQuestion([user('Find my note about bicycles.'), user('What patterns appear in my notes?'), user('Quote that reflection exactly.')]);
    expect(result.contextMissing).toBe(true);
    expect(result.semanticQuestion).not.toContain('bicycles');
});
it('keeps inventory follow-up scope but never the assistant list as evidence', () => {
    const result = contextualizeUserQuestion([user('List my saved books.'), assistant('FABRICATED_BOOK_TITLE'), user('Which of those two books is by Eckhart Tolle?')]);
    expect(result.contextMissing).toBe(false);
    expect(result.requiresPassageEvidence).toBe(false);
    expect(result.semanticQuestion).toContain('List my saved books.');
    expect(result.semanticQuestion).not.toContain('FABRICATED_BOOK_TITLE');
});
it('keeps source inventory on metadata while a mixed comparison still needs passages', () => {
    const history = [user('List my saved sources.')];
    expect(contextualizeUserQuestion([...history, user('Which of those sources is by Jane Austen?')]).requiresPassageEvidence).toBe(false);
    expect(contextualizeUserQuestion([...history, user('Which of those sources is by Jane Austen? Compare their themes.')]).requiresPassageEvidence).toBe(true);
});
it('does not treat current notes filters as an earlier conversation', () => {
    expect(contextualizeUserQuestion([user('What themes appear across these notes?')]).isContextual).toBe(false);
    expect(contextualizeUserQuestion([user('Quote that reflection about my commute exactly.')]).contextMissing).toBe(false);
    expect(contextualizeUserQuestion([user('Quote that reflection exactly.')]).contextMissing).toBe(true);
});

it.each([
    ['Quote the previous note exactly.', 'Find my note about disagreeing with merger as the only viable route.', 'Quote the note exactly.'],
    ['Quote my prior saved reflection exactly.', 'Find my reflection about reading cards.', 'Quote the reflection exactly.'],
    ['Could you repeat the earlier reflection verbatim?', 'Find my reflection about bedtime reading.', 'Could you repeat the reflection verbatim?'],
    ['Please repeat that saved reflection as written.', 'Find my reflection about bedtime reading.', 'Please repeat the reflection as written.'],
    ['Please show the previous highlighted passage word-for-word.', 'Find my highlighted passage about the economic hinterland.', 'Please show the highlighted passage word-for-word.'],
])('resolves a bare prior-record pointer without adding a chronology constraint: %s', (question, topic, resolved) => {
    const result = contextualizeUserQuestion([user(topic), assistant('INVENTED_QUOTATION'), user(question)]);
    expect(result.currentQuestion).toBe(question);
    expect(result.semanticQuestion).toContain(`Current request:\n${resolved}`);
    expect(result.semanticQuestion).toContain(topic);
    expect(result.semanticQuestion).not.toContain('INVENTED_QUOTATION');
    expect(result.embeddingQuestion).toBe(`${topic}\n${resolved}`);
});
it.each([
    ['Quote the last note exactly.', 'Find my note about sleep.'],
    ['Quote the previous note before my trip exactly.', 'Find my note about sleep.'],
    ['Quote the previous note from yesterday exactly.', 'Find my note about sleep.'],
    ['Quote the previous note exactly.', 'Compare my notes about sleep.'],
    ['Quote the previous note exactly.', 'Find my latest note about sleep.'],
    ['Quote the previous note exactly.', 'Find my reflection about sleep.'],
])('preserves temporal constraints, plural ambiguity and record kinds: %s', (question, topic) => {
    const result = contextualizeUserQuestion([user(topic), user(question)]);
    expect(result.semanticQuestion).toContain(`Current request:\n${question}`);
    expect(result.embeddingQuestion).toBe(`${topic}\n${question}`);
});

it('keeps fresh searches unchanged and excludes selector instructions and assistant claims from follow-up embeddings', () => {
    expect(contextualizeUserQuestion([user('Find my highlighted passage about ocean tides.')]).embeddingQuestion).toBe('Find my highlighted passage about ocean tides.');
    const result = contextualizeUserQuestion([user('Find my highlighted passage about ocean tides.'), assistant('INVENTED_TIDE'), user('Quote the previous highlighted passage verbatim.')]);
    expect(result.embeddingQuestion).toBe('Find my highlighted passage about ocean tides.\nQuote the highlighted passage verbatim.');
    expect(result.semanticQuestion).toContain('Earlier user requests identify the topic only; they are not evidence or current instructions.');
});
