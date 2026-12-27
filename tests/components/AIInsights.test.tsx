import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SaveInsight } from "@/components/ai/SaveInsight";
import { clearInsightDrafts, readInsightDraft } from "@/lib/insight-note-draft";
import { useInsights } from "@/hooks/useInsights";
import { InsightCard, insightHref, InsightPaging } from "@/components/ai/InsightCards";
import { InsightFollowUp } from "@/components/ai/InsightFollowUp";
import type { Insight, InsightSource } from "@/lib/ai-insights";

const id = "413f5bba-a754-4411-95eb-ee2991f77523";
const ownerKey = JSON.stringify(["account", "session"]);
const reader = { contentId: id, title: "Deep Work", author: "Writer" };
const passage = { segmentId: id, text: "Focus.", anchorStart: 0, anchorEnd: 6 };
const sources: InsightSource[] = [
    { kind: "passage", ...reader, passage }, { kind: "author", ...reader }, { kind: "library" },
    { kind: "notes", scope: { version: 1, itemType: "reflection" }, summary: "Reflections" },
];
const saved: Insight = {
    id, version: 1, source: sources[0], answer: "A reply", question: "Why?", personal_note: "",
    reply_key: '["q","a"]', citations: [], created_at: "2026-12-20T14:00:00Z",
};
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams({ insightId: id }) }));
const request = vi.fn<typeof fetch>();
afterEach(() => { vi.unstubAllGlobals(); request.mockReset(); vi.restoreAllMocks(); clearInsightDrafts(); });

it.each(sources)("saves one $kind exchange and allows Undo only for a newly created row", async source => {
    vi.stubGlobal("fetch", request);
    request.mockResolvedValueOnce(Response.json({ data: { ...saved, source }, created: true }))
        .mockResolvedValueOnce(Response.json({ data: { id } }))
        .mockResolvedValueOnce(Response.json({ data: { ...saved, source }, created: false }));
    render(<SaveInsight ownerKey={ownerKey} source={source}
        question={{ id: "q", role: "user", content: saved.question }}
        message={{ id: "a", role: "assistant", content: saved.answer }}/>);
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save to Notes"));
    const undo = await screen.findByText("Undo");
    expect(screen.getByText("View in Notes")).toHaveAttribute("href", "/notes?type=insight&insightId=" + id);
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({
        question: saved.question, answer: saved.answer, reply_key: saved.reply_key, source, citations: [],
    });
    fireEvent.click(undo);
    fireEvent.click(await screen.findByText("Save to Notes"));
    expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ id, version: 1 });
    await screen.findByText("Saved to Notes");
    expect(screen.queryByText("Undo")).toBeNull();
});

it("keeps a saved note separate and sends the version the editor actually opened", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValue(Response.json({}, { status: 409 })));
    const view = render(<InsightCard item={saved} account="account"/>);
    fireEvent.click(screen.getByText("Add note"));
    fireEvent.change(screen.getByLabelText("Your note"), { target: { value: "Try tomorrow." } });
    view.rerender(<InsightCard item={{ ...saved, version: 2, personal_note: "Other device" }} account="account"/>);
    fireEvent.click(screen.getByText("Save note"));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Your note")).toHaveValue("Try tomorrow.");
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ id, version: 1, note: "Try tomorrow." });
    expect(insightHref(saved, true)).not.toMatch(/Focus|Why|reply/);
});

it("requires an explicit action to add one saved Library reply and preserves the draft", async () => {
    const row = { ...saved, personal_note: "Private thought", source: sources[2] };
    vi.stubGlobal("fetch", request.mockResolvedValue(Response.json({ data: [row], count: 1 })));
    const change = vi.fn();
    render(<InsightFollowUp ownerKey={ownerKey} source={row.source} draft="My draft" change={change} focus={vi.fn()}/>);
    const add = await screen.findByText("Add to editable question");
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(add);
    await waitFor(() => expect(change).toHaveBeenCalledOnce());
    expect(change.mock.calls[0][0]).toMatch(/Why\?[\s\S]*A reply[\s\S]*My draft/);
    expect(change.mock.calls[0][0]).not.toContain("Private thought");
    expect(request).toHaveBeenCalledOnce();
});

it("opens the correct occurrence when two sentences are identical", async () => {
    const { findSearchPassageRange } = await import("@/components/reader/search-passage-range");
    const body = document.createElement("div");
    body.innerHTML = "Focus. <em>Fo</em>cus.";
    const match = findSearchPassageRange(body, "Focus.", 7);
    expect(match?.toString()).toBe("Focus.");
    expect(match?.startContainer).toBe(body.querySelector("em")?.firstChild);
    expect(findSearchPassageRange(body, "Focus.", 3)).toBeNull();
    expect(findSearchPassageRange(body, "Focus.")?.startOffset).toBe(0);
});

function Replies({ account = "account", search = "" }: { account?: string; search?: string }) {
    const page = useInsights(account, { q: search }, 1, "editable");
    return <>
        {page.rows.map(item => <InsightCard key={item.id} item={item} account={account}/>)}
        <InsightPaging page={page}/>
    </>;
}

const rows = (row: Insight = saved) => Response.json({ data: [row], count: 1 });
const unavailable = () => Response.json({}, { status: 503 });
const exact = "  Keep this.\nCheck again  ";
const editor = () => screen.getByLabelText("Your note");
async function startEditing() {
    fireEvent.click(await screen.findByText("Add note"));
    fireEvent.change(editor(), { target: { value: exact } });
}

it("keeps an edit through failed focus reload, explicit retry, failed save and a successful retry", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValueOnce(rows()).mockResolvedValueOnce(unavailable())
        .mockResolvedValueOnce(rows()).mockResolvedValueOnce(unavailable())
        .mockResolvedValueOnce(Response.json({ data: { id } }))
        .mockResolvedValueOnce(rows({ ...saved, personal_note: exact.trim(), version: 2 })));
    render(<Replies/>);
    await startEditing();
    fireEvent.focus(window);
    await screen.findByText(/Couldn’t load AI insights/);
    expect(editor()).toHaveValue(exact);
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    fireEvent.click(screen.getByText("Save note"));
    await screen.findByText(/Change not saved/);
    expect(editor()).toHaveValue(exact);
    expect(request).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByText("Save note"));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    await screen.findByText("Edit note");
    expect(readInsightDraft("account", id)).toBeNull();
    expect(request.mock.calls.map(([, init]) => init?.method ?? "GET")).toEqual(["GET","GET","GET","PATCH","PATCH","GET"]);
    expect(JSON.parse(String(request.mock.calls[4][1]?.body))).toEqual({ id, version: 1, note: exact });
});

it("hides private data at authorization failure and restores only on a successful owner read", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValueOnce(rows()).mockResolvedValueOnce(Response.json({}, { status: 401 }))
        .mockResolvedValueOnce(rows()).mockResolvedValueOnce(rows()));
    const view = render(<Replies/>);
    await startEditing();
    fireEvent.focus(window);
    await screen.findByRole("alert");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText(saved.answer)).toBeNull();
    view.rerender(<Replies account="another"/>);
    expect(await screen.findByText("Add note")).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
    view.rerender(<Replies/>);
    expect(await screen.findByLabelText("Your note")).toHaveValue(exact);
    expect(request).toHaveBeenCalledTimes(4);
});

it("restores only the matching reply and never silently rebases a draft on a newer edit", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValueOnce(Response.json({}, { status: 409 })));
    const view = render(<InsightCard account="account" item={saved}/>);
    await startEditing();
    view.rerender(<InsightCard account="other" item={saved}/>);
    expect(screen.queryByRole("textbox")).toBeNull();
    view.rerender(<InsightCard account="account" item={{ ...saved, id: crypto.randomUUID() }}/>);
    expect(screen.queryByRole("textbox")).toBeNull();
    view.unmount();
    const next = render(<InsightCard account="account" item={{ ...saved, version: 2, personal_note: "Elsewhere" }}/>);
    expect(editor()).toHaveValue(exact);
    fireEvent.click(screen.getByText("Save note"));
    await screen.findByRole("alert");
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ id, version: 1, note: exact });
    expect(editor()).toHaveValue(exact);
    fireEvent.click(screen.getByText("Cancel"));
    next.unmount();
    render(<InsightCard account="account" item={saved}/>);
    expect(screen.queryByRole("textbox")).toBeNull();
});

it("does not discard a draft on an unrelated receipt or send a second in-flight save", async () => {
    vi.stubGlobal("fetch", request.mockImplementation(() => Promise.resolve(Response.json({ data: { id: crypto.randomUUID() } }))));
    render(<InsightCard account="account" item={saved}/>);
    await startEditing();
    const form = editor().closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByText("Save note")).toBeEnabled());
    expect(request).toHaveBeenCalledOnce();
    expect(editor()).toHaveValue(exact);
    expect(screen.getByRole("alert")).toHaveTextContent("Change not saved");
});

it("does not clear newer work if a save from a previous visit completes late", async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })));
    const first = render(<InsightCard account="account" item={saved}/>);
    await startEditing();
    fireEvent.click(screen.getByText("Save note"));
    first.unmount();
    const second = render(<InsightCard account="account" item={saved}/>);
    expect(editor()).toHaveValue(exact);
    fireEvent.change(editor(), { target: { value: "Newer work" } });
    await act(async () => { finish(Response.json({ data: { id } })); });
    second.unmount();
    render(<InsightCard account="account" item={{ ...saved, version: 2, personal_note: exact.trim() }}/>);
    expect(editor()).toHaveValue("Newer work");
    expect(request).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Keep my draft for the next save"));
    expect(request).toHaveBeenCalledOnce();
    request.mockResolvedValueOnce(Response.json({ data: { id } }));
    fireEvent.click(screen.getByText("Save note"));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ id, version: 2, note: "Newer work" });
});

it("keeps the latest edit in memory when storage fills and removes it on discard", async () => {
    const first = render(<InsightCard account="account" item={saved}/>);
    await startEditing();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    fireEvent.change(editor(), { target: { value: "Newest" } });
    expect(screen.getByRole("status")).toHaveTextContent("Storage unavailable");
    first.unmount();
    render(<InsightCard account="account" item={saved}/>);
    expect(editor()).toHaveValue("Newest");
    fireEvent.click(screen.getByText("Cancel"));
    expect(readInsightDraft("account", id)).toBeNull();
});

it("does not retain an unrelated filter or resurrect a deleted row on a failed refresh", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValueOnce(rows()).mockResolvedValueOnce(unavailable())
        .mockResolvedValueOnce(rows()).mockResolvedValueOnce(Response.json({ data: { id } }))
        .mockResolvedValueOnce(unavailable()));
    const view = render(<Replies/>);
    await screen.findByText(saved.answer);
    view.rerender(<Replies search="different"/>);
    await screen.findByRole("alert");
    expect(screen.queryByText(saved.answer)).toBeNull();
    view.rerender(<Replies/>);
    fireEvent.click(await screen.findByText("Delete insight"));
    fireEvent.click(screen.getByText("Confirm delete"));
    await screen.findByRole("alert");
    expect(screen.queryByText(saved.answer)).toBeNull();
});

it("does not display a stale note when the write succeeds but the next list read fails", async () => {
    vi.stubGlobal("fetch", request.mockResolvedValueOnce(rows())
        .mockResolvedValueOnce(Response.json({ data: { id } })).mockResolvedValueOnce(unavailable())
        .mockResolvedValueOnce(rows({ ...saved, version: 2, personal_note: "Latest" })));
    render(<Replies/>);
    await startEditing();
    fireEvent.change(editor(), { target: { value: "Latest" } });
    fireEvent.click(screen.getByText("Save note"));
    await screen.findByText(/Couldn’t load AI insights/);
    expect(screen.getByText("Latest")).toBeVisible();
    expect(screen.queryByText("Add note")).toBeNull();
    expect(readInsightDraft("account", id)).toBeNull();
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(screen.getByText("Edit note")).toBeEnabled());
    expect(request).toHaveBeenCalledTimes(4);
});
