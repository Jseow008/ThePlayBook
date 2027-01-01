import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MockLanguageModelV3 } from "ai/test";
import { NextRequest } from "next/server";
import { AuthorChat } from "@/components/reader/AuthorChat";
import { POST } from "@/app/api/chat/author/route";
import { FOLLOW_UP_ACTIONS, STARTER_PROMPTS } from "@/lib/author-chat-suggestions";
import { cases as examples } from "../../docs/evidence/author-chat-examples-local-20270102.json";

// Exercise both button clicks, recovery, the SDK stream and the actual route.
// Stub the catalog, admission and provider boundaries. Never call a live service in CI.
const fixture = vi.hoisted(() => ({
    source: { title: "On attention", author: "Ava Chen", type: "book", content_contributor: [] },
    segment: { id: "a", title: "Attention", markdown_body: "Switching tasks leaves attention behind.", order_index: 0 },
    select: vi.fn(), model: vi.fn(), segments: vi.fn(),
}));
vi.mock("@/hooks/useVerifiedChatSession", () => ({
    useVerifiedChatSession: () => ({ ownerKey: null, verificationState: "signed-out" }),
}));
vi.mock("@/lib/supabase/server", () => ({
    createClient: async () => ({
        auth: { getUser: async () => ({ data: { user: null } }) },
        from(table: string) {
            const query = {
                select: () => query, eq: () => query, is: () => query, order: () => query,
                abortSignal: () => table === "segment" ? { data: fixture.segments() } : query,
                maybeSingle: () => ({ data: fixture.source }),
            };
            return query;
        },
    }),
}));
vi.mock("@/lib/server/ai-rate-limit", () => ({ aiRateLimit: async () => ({ success: true }) }));
vi.mock("@/lib/server/after-response", () => ({ afterResponse: vi.fn() }));
vi.mock("@/lib/server/ai-spending", () => ({
    withAiSpendingScope: (_req: unknown, _feature: string, run: () => unknown) => run(),
    reserveAiProviderCall: async () => ({ record: vi.fn() }),
    aiSpendingFailureResponse: () => null,
}));
vi.mock("@/lib/server/personal-evidence-selector", async importOriginal => ({
    ...await importOriginal<typeof import("@/lib/server/personal-evidence-selector")>(),
    selectPersonalEvidence: fixture.select,
}));
vi.mock("@ai-sdk/openai", () => ({ openai: fixture.model }));
// Keep the real word chunks and completion event. Sleeping 20 ms per word
// makes the controls race the assertion deadline on a busy test worker.
vi.mock("ai", async importOriginal => {
    const sdk = await importOriginal<typeof import("ai")>();
    return {
        ...sdk,
        smoothStream: (options: Parameters<typeof sdk.smoothStream>[0]) =>
            sdk.smoothStream({ ...options, delayInMs: null }),
    };
});

const contentId = "123e4567-e89b-12d3-a456-426614174000";
const sources = [
    { type: "book", author: "Ava Chen", speaker: "Ava Chen" },
    { type: "podcast", author: "Zoe Beck with Theo Park", speaker: "Theo Park" },
    { type: "podcast", author: "Mia Ross with Kai Wells and Arun Khan", speaker: "Kai Wells" },
    { type: "video", author: "Uma Vale", speaker: "Uma Vale" },
];
const reader = () => render(<AuthorChat contentId={contentId} authorName={fixture.source.author}
    contentTitle={fixture.source.title} onClose={vi.fn()} />);
async function waitForFollowUp(label: string) {
    // Don't compute accessible names for the whole dialog on each text delta.
    await screen.findByText(label, { selector: "button" });
    return screen.getByRole("button", { name: label });
}
const first = "Attention stays with the previous task.";
const next = "Urgent coordination could justify the switch.";

function provider(answers = [first, next]) {
    let count = 0;
    return new MockLanguageModelV3({ doStream: async () => ({
        stream: new ReadableStream({ start(out) {
            out.enqueue({ type: "stream-start", warnings: [] });
            out.enqueue({ type: "text-start", id: "a" });
            out.enqueue({ type: "text-delta", id: "a", delta: answers[count++] });
            out.enqueue({ type: "text-end", id: "a" });
            out.enqueue({ type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 8, text: 8, reasoning: 0 },
            } });
            out.close();
        } }),
    }) });
}

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    fixture.source.type = sources[0].type;
    fixture.source.author = sources[0].author;
    vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "x".repeat(32));
    vi.stubEnv("OPENAI_API_KEY", "offline");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        if (url !== "/api/chat/author") throw new Error("Unexpected request");
        return POST(new NextRequest("http://localhost" + url, { ...init, signal: init.signal ?? undefined }));
    });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true });
    fixture.segments.mockReturnValue([fixture.segment]);
    fixture.select.mockResolvedValue({ ids: ["source_segment:" + contentId] });
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const pairs = sources.flatMap(source => STARTER_PROMPTS.flatMap(starter =>
    FOLLOW_UP_ACTIONS.map(action => ({ ...source, starter, ...action }))));
it.each(pairs)("$type ($speaker) continues $starter → $label", async ({ type, author, speaker, starter, label, prompt }) => {
    fixture.source.type = type;
    fixture.source.author = author;
    const model = provider();
    fixture.model.mockReturnValue(model);
    const view = reader();
    fireEvent.click(await screen.findByRole("button", { name: starter }));
    await waitForFollowUp(label);
    if (starter === "What's the core argument?" && label === "What's the counterargument?") {
        view.unmount();
        reader(); // Same-tab reload must preserve the completed turn, including its metadata.
    }
    fireEvent.click(await screen.findByRole("button", { name: label }));
    await screen.findByText(next);
    expect(fixture.segments).toHaveBeenCalledTimes(2);
    expect(fixture.select).toHaveBeenCalledTimes(1);
    const selection = fixture.select.mock.calls[0][0];
    expect(selection.question).toBe("What's the core argument?");
    expect(selection.candidates[0].fields[0].text).toContain(fixture.segment.markdown_body);
    expect(model.doStreamCalls).toHaveLength(2);
    for (const call of model.doStreamCalls) {
        expect(call.prompt[0].content).toContain(`You are ${speaker}, speaking about "${fixture.source.title}"`);
        expect(call.prompt[0].content).toContain(fixture.segment.markdown_body);
    }
    expect(model.doStreamCalls[1].prompt[0]).toEqual(model.doStreamCalls[0].prompt[0]);
    const turns = model.doStreamCalls[1].prompt;
    expect(turns[0].content).not.toContain(first);
    expect(turns.slice(1).map(turn => [turn.role, turn.content])).toEqual([
        ["user", [{ type: "text", text: starter }]],
        ["assistant", [{ type: "text", text: first }]],
        ["user", [{ type: "text", text: prompt }]],
    ]);
});

it.each([
    {
        source: sources[2],
        challenge: "A skeptic would question the strategy.\n\nThey might ask whether bundles trap customers.",
        closing: "The products reinforce each other.",
        rebuttal: "Each product offers distinct value.",
    },
    {
        source: sources[3],
        challenge: "A skeptic might say unity is social. They might question divine action.",
        closing: "The speaker appeals to Scripture.",
        rebuttal: "Social bonds do not exclude divine action.",
    },
])("keeps the full $source.type reply across reload but challenges the skeptic's point", async ({ source, challenge, closing, rebuttal }) => {
    fixture.source.type = source.type;
    fixture.source.author = source.author;
    const full = challenge + "\n\n" + closing;
    const model = provider([full, rebuttal]);
    fixture.model.mockReturnValue(model);
    const view = reader();
    const opener = STARTER_PROMPTS[1];
    const counter = FOLLOW_UP_ACTIONS[2];
    fireEvent.click(await screen.findByRole("button", { name: opener }));
    // Wait for the streamed text before looking for the post-completion actions.
    await screen.findByText(closing, { exact: false });
    await screen.findByRole("button", { name: counter.label });
    view.unmount();
    reader();
    fireEvent.click(await screen.findByRole("button", { name: counter.label }));
    await screen.findByText(rebuttal);
    expect(document.body.textContent).toContain(closing);
    expect(fixture.segments).toHaveBeenCalledTimes(2);
    expect(fixture.select).toHaveBeenCalledTimes(1);
    const [firstCall, secondCall] = model.doStreamCalls;
    expect(secondCall.prompt[0]).toEqual(firstCall.prompt[0]);
    expect(secondCall.prompt.slice(1).map(turn => [turn.role, turn.content])).toEqual([
        ["user", [{ type: "text", text: opener }]],
        ["assistant", [{ type: "text", text: challenge }]],
        ["user", [{ type: "text", text: counter.prompt }]],
    ]);
});

it.each(examples)("keeps the complete reply on reload and sends the verified example focus for $label",
    async ({ question, previousAnswer, followUp, writerExcerpt }) => {
        const model = provider([previousAnswer, next]);
        fixture.model.mockReturnValue(model);
        const view = reader();
        fireEvent.click(await screen.findByRole("button", { name: question }));
        const label = FOLLOW_UP_ACTIONS[1].label;
        await waitForFollowUp(label);
        view.unmount();
        reader();
        fireEvent.click(await screen.findByRole("button", { name: label }));
        await screen.findByText(next);
        for (const paragraph of previousAnswer.split("\n\n")) expect(document.body.textContent).toContain(paragraph);
        expect(fixture.segments).toHaveBeenCalledTimes(2);
        expect(fixture.select).toHaveBeenCalledTimes(1);
        const [opening, reply] = model.doStreamCalls;
        expect(reply.prompt[0]).toEqual(opening.prompt[0]);
        expect(reply.prompt.slice(1).map(turn => [turn.role, turn.content])).toEqual([
            ["user", [{ type: "text", text: question }]],
            ["assistant", [{ type: "text", text: writerExcerpt }]],
            ["user", [{ type: "text", text: followUp }]],
        ]);
    });

const target = "Reviewers audited the reasoning behind the forecasts. A review cannot guarantee success.";
const different = "Delivery planning uses supplier lead times.";
it.each([
    { name: "clear match", other: different, narrow: true },
    { name: "tie", other: "Reviewers audit the reasoning behind forecasts about deliveries.", narrow: false },
    { name: "close match", other: "Reviewers audit the reasoning in delivery forecasts.", narrow: false },
    { name: "multiple speakers", other: different, narrow: false, panel: true },
    { name: "different follow-up", other: different, narrow: false, deeper: true },
    { name: "weak overlap", other: different, narrow: false, weak: true },
    { name: "long source", other: different.repeat(400), narrow: false },
    { name: "overview with examples in later chapters", other: different, narrow: false, starter: 0 },
    { name: "skeptic's overview", other: different, narrow: false, starter: 1 },
    { name: "most important idea", other: different, narrow: false, starter: 3 },
])("selects a complete section only for a clear example focus ($name)", async test => {
    if (test.panel) {
        fixture.source.type = sources[2].type;
        fixture.source.author = sources[2].author;
    }
    fixture.segments.mockReturnValue([
        { ...fixture.segment, markdown_body: target },
        { id: "b", title: "Planning", order_index: 1, markdown_body: test.other },
    ]);
    const point = test.weak ? "Check your reasoning and forecasts before committing."
        : "Reviewers can audit the reasoning behind forecasts, especially when the stakes are high.";
    const model = provider(["Plan your work.\n\nReview the assumptions. " + point, next]);
    fixture.model.mockReturnValue(model);
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[test.starter ?? 2] }));
    fireEvent.click(await waitForFollowUp(FOLLOW_UP_ACTIONS[test.deeper ? 0 : 1].label));
    await screen.findByText(next);
    const [opening, reply] = model.doStreamCalls;
    const system = String(opening.prompt[0].content);
    expect(system).toContain("## Planning");
    const focused = system.replace(/<SOURCE_MATERIAL_START>[\s\S]*?<SOURCE_MATERIAL_END>/,
        "<SOURCE_MATERIAL_START>\n## Attention\n" + target + "\n<SOURCE_MATERIAL_END>");
    expect(reply.prompt[0].content).toBe(test.narrow ? focused : system);
    expect(fixture.segments).toHaveBeenCalledTimes(2);
    expect(fixture.select).toHaveBeenCalledTimes(1);
});

it("follows the newest point through successive clicks without spending another overview check", async () => {
    const answers = [first, "Attention has to shift twice.", "A call can interrupt a calculation.", next];
    const model = provider(answers);
    fixture.model.mockReturnValue(model);
    reader();
    const questions = [STARTER_PROMPTS[0], ...FOLLOW_UP_ACTIONS.map(action => action.prompt)];
    const labels = [STARTER_PROMPTS[0], ...FOLLOW_UP_ACTIONS.map(action => action.label)];
    for (const [i, name] of labels.entries()) {
        fireEvent.click(await screen.findByRole("button", { name }));
        await screen.findByText(answers[i]);
        if (i > 0) {
            const turns = model.doStreamCalls[i].prompt.slice(1);
            expect(turns.map(turn => turn.content)).toEqual([
                [{ type: "text", text: questions[i - 1] }],
                [{ type: "text", text: answers[i - 1] }],
                [{ type: "text", text: questions[i] }],
            ]);
        }
    }
    expect(fixture.segments).toHaveBeenCalledTimes(4);
    expect(fixture.select).toHaveBeenCalledTimes(1);
    expect(model.doStreamCalls).toHaveLength(4);
});

it("withholds the buttons when the server cannot verify a completed turn", async () => {
    vi.stubEnv("ACCOUNT_DATA_CURSOR_SECRET", "");
    fixture.model.mockReturnValue(provider());
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[0] }));
    await screen.findByText(first);
    expect(screen.queryByRole("button", { name: FOLLOW_UP_ACTIONS[2].label })).toBeNull();
});

it("still checks attribution when an overview uses a neutral narrator", async () => {
    fixture.source.author = "Ava Chen and Kai Wells";
    const model = provider();
    fixture.model.mockReturnValue(model);
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[0] }));
    fireEvent.click(await screen.findByRole("button", { name: FOLLOW_UP_ACTIONS[2].label }));
    await screen.findByText(next);
    expect(fixture.select).toHaveBeenCalledTimes(2);
    expect(model.doStreamCalls[1].prompt[0].content).toContain("You are a neutral narrator");
    expect(model.doStreamCalls[1].prompt.at(-2)?.role).toBe("assistant");
});

it("keeps the evidence gate active and offers no follow-up after a refusal", async () => {
    const model = provider();
    fixture.model.mockReturnValue(model);
    fixture.select.mockResolvedValueOnce({ ids: [] });
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[1] }));
    await screen.findByText(/supplied text does not establish/);
    expect(model.doStreamCalls).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Go deeper" })).toBeNull();
});

const second = { id: "b", title: "Rest", markdown_body: "Taking breaks protects focus.", order_index: 1 };

it("does not carry a previous answer across a source revision", async () => {
    const model = provider();
    fixture.model.mockReturnValue(model);
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[0] }));
    const counter = await screen.findByRole("button", { name: FOLLOW_UP_ACTIONS[2].label });
    fixture.segments.mockReturnValue([second]);
    fireEvent.click(counter);
    await screen.findByText(/Which idea from this source/);
    expect(fixture.select).toHaveBeenCalledTimes(1);
    expect(model.doStreamCalls).toHaveLength(1);
});

it.each(["sections", "isolated", "neither"])("requires direct section support if the work has no unified thesis (%s)", async support => {
    const supported = support !== "neither";
    const checks = support === "sections" ? 2 : 3;
    const model = provider();
    fixture.model.mockReturnValue(model);
    fixture.segments.mockReturnValue([fixture.segment, second]);
    const direct = { ids: ["source_segment:" + contentId + ":0"] };
    fixture.select.mockResolvedValueOnce({ ids: [] })
        .mockResolvedValueOnce(support === "sections" ? direct : { ids: [] });
    if (checks === 3) fixture.select.mockResolvedValueOnce(supported ? direct : { ids: [] });
    reader();
    const starter = support === "isolated" ? STARTER_PROMPTS[1] : STARTER_PROMPTS[3];
    fireEvent.click(await screen.findByRole("button", { name: starter }));
    await screen.findByText(supported ? first : /supplied text does not establish/);
    expect(fixture.select).toHaveBeenCalledTimes(checks);
    expect(fixture.select.mock.calls[0][0].candidates).toHaveLength(1);
    expect(fixture.select.mock.calls[1][0]).toMatchObject({
        question: STARTER_PROMPTS[0],
        candidates: [fixture.segment, second].map(({ title, markdown_body }) => ({
            fields: [{ name: "sourceText", text: `## ${title}\n${markdown_body}` }],
        })),
    });
    if (checks === 3) {
        expect(fixture.select.mock.calls[2][0]).toMatchObject({
            question: STARTER_PROMPTS[0],
            candidates: [{ id: direct.ids[0], title: fixture.segment.title,
                fields: [{ name: "sourceText", text: `## ${fixture.segment.title}\n${fixture.segment.markdown_body}` }] }],
        });
    }
    expect(model.doStreamCalls).toHaveLength(supported ? 1 : 0);
    if (supported) {
        expect(model.doStreamCalls[0].prompt[0].content).toContain(second.markdown_body);
        const followUp = support === "isolated" ? FOLLOW_UP_ACTIONS[0] : FOLLOW_UP_ACTIONS[2];
        fireEvent.click(await screen.findByRole("button", { name: followUp.label }));
        await screen.findByText(next);
        expect(fixture.segments).toHaveBeenCalledTimes(2);
        expect(fixture.select).toHaveBeenCalledTimes(checks);
        expect(model.doStreamCalls[1].prompt.at(-2)?.role).toBe("assistant");
    }
});

it("rechecks a specific question when discussing it, even with a valid previous answer", async () => {
    const model = provider();
    fixture.model.mockReturnValue(model);
    reader();
    const question = "What happens to attention when I switch tasks?";
    fireEvent.change(await screen.findByRole("textbox"), { target: { value: question } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    const button = await screen.findByRole("button", { name: FOLLOW_UP_ACTIONS[2].label });
    fixture.select.mockResolvedValueOnce({ ids: [] });
    fireEvent.click(button);
    await screen.findByText(/supplied text does not establish/);
    expect(fixture.select).toHaveBeenCalledTimes(2);
    expect(fixture.select.mock.calls[1][0].question).toBe(question);
    expect(JSON.stringify(fixture.select.mock.calls[1][0])).not.toContain(first);
    expect(model.doStreamCalls).toHaveLength(1);
});

it("checks an unsupported new fact independently even after a successful overview", async () => {
    const model = provider();
    fixture.model.mockReturnValue(model);
    fixture.segments.mockReturnValue([fixture.segment, second]);
    reader();
    fireEvent.click(await screen.findByRole("button", { name: STARTER_PROMPTS[0] }));
    await screen.findByRole("button", { name: FOLLOW_UP_ACTIONS[2].label });
    const question = "When was the first experiment published?";
    fixture.select.mockResolvedValueOnce({ ids: [] });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: question } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await screen.findByText(/supplied text does not establish/);
    expect(fixture.select).toHaveBeenCalledTimes(2);
    expect(fixture.select.mock.calls[1][0].question).toBe(question);
    expect(model.doStreamCalls).toHaveLength(1);
    expect(screen.queryByRole("button", { name: FOLLOW_UP_ACTIONS[2].label })).toBeNull();
});
