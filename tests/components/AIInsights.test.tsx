import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SaveInsight } from "@/components/ai/SaveInsight";
import { InsightCard, insightHref } from "@/components/ai/InsightCards";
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
afterEach(() => { vi.unstubAllGlobals(); request.mockReset(); });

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
