import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LandingProductDemo } from "@/components/ui/landing/LandingProductDemo";
import { libraryQuestions } from "@/components/ui/landing/libraryQuestions";
import library from "@/components/ui/landing/sampleLibrary.json";
import { demo } from "@/components/ui/landing/landingDemoContent";
import { LandingCTA } from "@/components/ui/landing/LandingFooter";
import { captureAnalyticsEvent } from "@/lib/analytics";

vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("Interactive landing sample", () => {
  const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  const type = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } });

  it("replaces note search with a marked example in the same Deep segment", () => {
    render(<LandingProductDemo />);
    tap("Notes");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByText("The Compounding Nature of Marginal Gains")).toBeVisible();
    expect(screen.getByTitle("View note")).toHaveClass("bg-highlight-blue");
    tap(/Small, seemingly/);
    expect(screen.getByText(demo.passages[1].note)).toBeVisible();
    tap("Close note");
    expect(screen.queryByText(demo.passages[1].note)).toBeNull();
  });

  it("saves, revisits, edits and deletes a private sentence note locally", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Notes");
    tap(/Habits function/);
    tap("Add note");
    type("   ");
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    type("A private annotation");
    tap("Save note");
    tap("Highlights");
    expect(screen.queryByTitle("View note")).toBeNull();
    tap("Notes");
    tap(/Habits function/);
    expect(screen.getByText("A private annotation")).toBeVisible();
    tap("Edit note");
    type("Discard me");
    tap("Cancel");
    tap(/Habits function/);
    tap("Edit note");
    expect(screen.getByLabelText("Your note")).toHaveValue("A private annotation");
    type("Edited");
    tap("Save note");
    tap(/Habits function/);
    expect(screen.getByText("Edited")).toBeVisible();
    tap("Delete note");
    tap(/Habits function/);
    expect(screen.getByRole("button", { name: "Add note" })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(captureAnalyticsEvent).mock.calls)).not.toContain("private annotation");
  });

  it("anchors a note to selected words and protects overlapping notes", () => {
    render(<LandingProductDemo />);
    tap("Notes");
    const line = screen.getByRole("button", { name: /Habits function/ });
    const range = document.createRange();
    range.setStart(line.firstChild!, 0);
    range.setEnd(line.firstChild!, 6);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    tap("Add note");
    expect(screen.getByRole("blockquote")).toHaveTextContent(/^Habits$/);
    type("Selected words");
    tap("Save note");
    expect(screen.getByText("Habits")).toHaveClass("bg-highlight-blue");
    range.selectNodeContents(line);
    window.getSelection()!.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    expect(screen.getByText(/outside the existing note/)).toBeVisible();
    tap("Close note");
    tap(/Habits function/);
    expect(screen.getByText("Selected words")).toBeVisible();
  });

  it("resets the note when the initial selection changes", () => {
    const { rerender } = render(<LandingProductDemo />);
    tap("Notes");
    rerender(<LandingProductDemo highlight={demo.passages[0]} />);
    tap("Notes");
    tap(/Habits function/);
    expect(screen.getByText(demo.passages[0].note)).toBeVisible();
  });

  it("toggles highlights independently and keeps them across feature switches", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    const excerpt = () => within(screen.getByRole("group", { name: "Highlights" }));
    const sentences = () => excerpt().getAllByRole("button");
    const selection = () => sentences().slice(0, 3).map(button => button.getAttribute("aria-pressed"));
    expect(sentences()).toHaveLength(7);
    expect(selection()).toEqual(["true", "false", "false"]);
    expect(excerpt().queryByRole("link")).toBeNull();
    expect(excerpt().queryByText("Sample")).toBeNull();
    fireEvent.click(sentences()[1]);
    expect(selection()).toEqual(["true", "true", "false"]);
    fireEvent.click(sentences()[0]);
    fireEvent.click(excerpt().getByRole("button", { name: "Delete highlight" }));
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    fireEvent.click(screen.getByRole("button", { name: "Highlights" }));
    expect(selection()).toEqual(["false", "true", "false"]);
    fireEvent.click(sentences()[1]);
    fireEvent.click(excerpt().getByRole("button", { name: "Delete highlight" }));
    expect(selection()).toEqual(["false", "false", "false"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses trimmed reader offsets and saves in yellow without requiring a colour or offering notes", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    const line = screen.getByRole("button", { name: /This mathematical/ });
    const range = document.createRange();
    range.setStart(line.firstChild!, 4);
    range.setEnd(line.firstChild!, 18);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    fireEvent(document, new Event("selectionchange"));
    expect(screen.queryByRole("button", { name: /Add note|yellow highlight/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Highlight" }));
    const word = screen.getByText("mathematical");
    expect(word).toHaveClass("bg-highlight-yellow");
    fireEvent.click(word);
    fireEvent.click(screen.getByRole("button", { name: "blue highlight" }));
    expect(word).toHaveClass("bg-highlight-blue");
    fireEvent.click(word);
    expect(screen.queryByRole("button", { name: /Add note|Edit note/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    fireEvent.click(screen.getByRole("button", { name: "Highlights" }));
    expect(screen.getByText("mathematical")).toHaveClass("bg-highlight-blue");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("counts, saves, edits and deletes a visit-only reflection", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Reflections");
    const field = screen.getByLabelText("What idea do you want to remember from this?");
    expect(field).toHaveAttribute("maxlength", "1000");
    tap("Clear text");
    expect(screen.getByRole("button", { name: "Save reflection" })).toBeDisabled();
    tap("Use example");
    expect(field).not.toHaveValue("");
    type("My idea");
    expect(screen.getByText("7 / 1000")).toBeVisible();
    tap("Save reflection");
    tap("Notes");
    tap("Reflections");
    expect(screen.getByText("My idea")).toBeVisible();
    tap("Edit reflection");
    type("A new idea");
    tap("Save reflection");
    expect(screen.getByText("A new idea")).toBeVisible();
    tap("Delete reflection");
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fades between distinct feature descriptions", () => {
    render(<LandingProductDemo />);
    for (const [name, copy] of [["Highlights", /Save the passages/], ["Notes", /Capture your thoughts/],
      ["Reflections", /Pause, reflect/], ["Ask AI", /Connect ideas across/]] as const) {
      fireEvent.click(screen.getByRole("button", { name }));
      const panel = within(screen.getByRole("group", { name }));
      expect(panel.queryByRole("heading")).toBeNull();
      expect(panel.queryByText(/^Sample( conversation)?$/)).toBeNull();
      expect(screen.getByText(copy)).toHaveAttribute("aria-hidden", "false");
    }
  });

  it("opens the sample library first, streams a reply and keeps the two conversations independent", () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Ask AI");
    expect(screen.getByRole("button", { name: "Ask My Library" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("This demo uses prewritten responses.")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(4);
    tap(libraryQuestions[0].question);
    expect(screen.getByText("Thinking...")).toBeVisible();
    act(() => vi.advanceTimersByTime(1800));
    const thread = screen.getByRole("region", { name: "Sample conversation" });
    expect(thread).toHaveTextContent("You read about compounding");
    expect(thread).not.toHaveTextContent("Excerpt labels indicate");
    expect(screen.queryByRole("group", { name: "Sources" })).toBeNull();
    tap("Ask the Author");
    tap(/core argument/);
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole("status")).toHaveTextContent("taking you");
    tap("Ask My Library");
    expect(screen.getByRole("status").textContent).toBe(libraryQuestions[0].reply);
    tap("Notes");
    tap("Ask AI");
    expect(screen.getByRole("group", { name: "Sources" })).toBeVisible();
    tap("Restart conversation");
    expect(screen.queryByRole("group", { name: "Sources" })).toBeNull();
    tap("Ask the Author");
    expect(screen.getByRole("status")).toHaveTextContent("taking you");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows all five saved titles before a question and expands one title at a time", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Ask AI");
    expect(screen.queryByText(/Ask about sample highlights/)).toBeNull();
    tap(/View sample library/);
    const panel = within(screen.getByRole("region", { name: "Sample library" }));
    expect(screen.queryByRole("region", { name: "Sample conversation" })).toBeNull();
    expect(panel.getAllByRole("button")).toHaveLength(5);
    for (const item of Object.values(library)) {
      const button = panel.getByText(item.title).closest("button")!;
      expect(button).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(button);
      expect(panel.getAllByRole("button", { expanded: true })).toEqual([button]);
      expect(panel.getByText(item.highlight)).toBeVisible();
      expect(panel.getByText(item.note)).toBeVisible();
      expect(panel.getByText(item.reflection)).toBeVisible();
      if ("episode" in item) expect(panel.getByText(item.episode)).toBeVisible();
    }
    tap(/Huberman Lab/);
    expect(panel.queryByRole("button", { expanded: true })).toBeNull();
    tap("Back to chat");
    expect(screen.getByRole("group", { name: "Sample questions" })).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the conversation while browsing saved entries during and after playback", () => {
    vi.useFakeTimers();
    render(<LandingProductDemo />);
    tap("Ask AI");
    tap(libraryQuestions[0].question);
    tap(/View sample library/);
    tap(/Deep Work/);
    act(() => vi.advanceTimersByTime(6000));
    fireEvent.keyDown(screen.getByRole("region", { name: "Sample library" }), { key: "Escape" });
    act(() => vi.advanceTimersByTime(50));
    expect(screen.getByRole("button", { name: /View sample library/ })).toHaveFocus();
    expect(screen.getByRole("status").textContent).toBe(libraryQuestions[0].reply);
    tap(/View sample library/);
    tap("Back to chat");
    expect(screen.getByRole("group", { name: "Sources" })).toBeVisible();
    expect(screen.getByRole("status").textContent).toBe(libraryQuestions[0].reply);
  });

  it("answers all four Library questions directly with the appropriate source types", () => {
    const [where, habits, comparison, next] = libraryQuestions;
    expect(where.reply).toMatch(/psychology of money/i);
    expect(where.reply).toMatch(/atomic habits/i);
    expect(where.sources.map(s => s.item).sort()).toEqual(["habits", "money"]);
    expect(habits.sources.every(s => s.kind === "note")).toBe(true);
    expect(habits.reply).toMatch(/phone/i);
    expect(habits.reply).toMatch(/five pages/i);
    expect(comparison.reply).toMatch(/both.*compounding/i);
    expect(new Set(comparison.sources.map(s => s.item))).toEqual(new Set(["habits", "money"]));
    expect([...where.sources, ...comparison.sources].every(s => s.kind === "passage")).toBe(true);
    expect(next.sources.every(s => s.kind === "reflection")).toBe(true);
    expect(next.reply).toMatch(/move your phone/i);
    expect(next.reply).toMatch(/following night/i);
  });

  it("replays the four captured replies with only the returned source groups", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Reflections");
    type("Private draft");
    tap("Save reflection");
    tap("Ask AI");
    let sourceGroups = 0;
    for (const prompt of libraryQuestions) {
      tap(prompt.question);
      expect(screen.getByRole("status").textContent).toBe(prompt.reply);
      const groups = screen.queryAllByRole("group", { name: "Sources" });
      expect(prompt.reply).not.toMatch(/couldn.t find enough|saved evidence matching/i);
      expect(prompt.sources.length).toBeGreaterThan(0);
      sourceGroups += 1;
      expect(groups).toHaveLength(sourceGroups);
      expect(within(groups.at(-1)!).getAllByRole("button")).toHaveLength(prompt.sources.length);
      expect(screen.getByRole("region", { name: "Sample conversation" })).not.toHaveTextContent("Private draft");
    }
    expect(screen.queryByRole("group", { name: "Sample questions" })).toBeNull();
    tap("Reflections");
    expect(screen.getByText("Private draft")).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(libraryQuestions.filter(prompt => prompt.sources.length))(
    "opens each cited excerpt and returns to the answer for $question",
    prompt => {
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      vi.stubGlobal("fetch", vi.fn());
      render(<LandingProductDemo />);
      tap("Ask AI");
      tap(prompt.question);
      const thread = screen.getByRole("region", { name: "Sample conversation" });
      const status = screen.getByRole("status");
      const citations = within(screen.getByRole("group", { name: "Sources" })).getAllByRole("button");
      expect(citations).toHaveLength(prompt.sources.length);
      for (const [index, ref] of prompt.sources.entries()) {
        const { item, kind } = ref;
        const entry = library[item];
        expect(citations[index]).toHaveTextContent(entry.title);
        fireEvent.click(citations[index]);
        const view = screen.getByLabelText("Sample source");
        expect(view).toHaveTextContent("Cited " + kind);
        const cited = ref.kind === "passage" ? ref.text : entry[ref.kind];
        expect(cited.trim().length).toBeGreaterThan(0);
        expect(view.textContent).toContain(cited);
        if (ref.kind === "passage") {
          expect(citations[index]).toHaveTextContent(ref.segment);
          expect(view).toHaveTextContent(ref.segment);
        } else {
          for (const other of ["highlight", "note", "reflection"] as const) {
            if (other !== kind) expect(view).not.toHaveTextContent(entry[other]);
          }
        }
        if (index === 0) fireEvent.keyDown(view, { key: "Escape" });
        else fireEvent.click(screen.getByText("Back to answer"));
        expect(thread).toBeVisible();
        expect(status.textContent).toBe(prompt.reply);
      }
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("plays a labelled local conversation, preserves history and cancels on restart", () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    tap("Ask the Author");
    const panel = within(screen.getByRole("group", { name: "Ask AI" }));
    expect(panel.getByText("James Clear", { selector: "strong" })).toBeVisible();
    expect(panel.getByText(/Prewritten AI persona/)).toHaveTextContent("James Clear");
    expect(within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(4);
    fireEvent.click(panel.getByRole("button", { name: /core argument/ }));
    expect(panel.getByText("Thinking...")).toBeVisible();
    act(() => vi.advanceTimersByTime(1800));
    expect(panel.getByText(/^Small changes/, { selector: "p" })).not.toHaveTextContent("taking you");
    act(() => vi.advanceTimersByTime(4000));
    expect(panel.getByRole("status")).toHaveTextContent("taking you");
    tap("Reflections");
    tap("Ask AI");
    expect(panel.getByText(/^Small changes/, { selector: "p" })).toBeVisible();
    fireEvent.click(panel.getByRole("button", { name: /skeptic/ }));
    expect(panel.getByText(/^Small changes/, { selector: "p" })).toBeVisible();
    fireEvent.click(panel.getByRole("button", { name: /Restart/ }));
    act(() => vi.advanceTimersByTime(6000));
    expect(within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(4);
    expect(panel.queryByText(/tiny steps/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows complete sample answers immediately for reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<LandingProductDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    tap("Ask the Author");
    const panel = within(screen.getByRole("group", { name: "Ask AI" }));
    for (const prompt of within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")) fireEvent.click(prompt);
    expect(panel.getByRole("status")).toHaveTextContent("your bookshelf");
    expect(panel.queryByText("Thinking...")).toBeNull();
  });

  it("retains free registration at the end", () => {
    render(<LandingCTA />);
    expect(screen.getByRole("link", { name: "Create your free library" })).toHaveAttribute("href", "/login");
  });
});
