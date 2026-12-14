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

  it("shares demo appearance across reading tabs and only the theme with chat", () => {
    vi.stubGlobal("fetch", vi.fn());
    const { unmount } = render(<LandingProductDemo />);
    const excerpt = () => screen.getByRole("group", { name: /Compounding Nature/ });
    expect(excerpt()).toHaveClass("reader-size-small", "reader-font-serif", "reader-spacing-default");
    tap("Appearance");
    tap("Sepia");
    tap("Sans");
    tap("Increase font size");
    tap("Relaxed line spacing");
    tap("Close Appearance");
    const classes = ["reader-size-medium", "reader-font-sans", "reader-spacing-relaxed"];
    expect(excerpt()).toHaveClass(...classes);
    tap("Notes");
    expect(excerpt()).toHaveClass(...classes);

    tap("Ask AI");
    expect(screen.getByRole("group", { name: "Ask AI" })).toHaveClass("reader-sepia");
    expect(screen.queryByRole("button", { name: "Appearance" })).toBeNull();
    tap("Highlights");
    expect(excerpt()).toHaveClass(...classes);
    expect(fetch).not.toHaveBeenCalled();
    unmount();
    render(<LandingProductDemo />);
    expect(screen.getByRole("group", { name: "Highlights" })).toHaveClass("reader-dark");
    expect(excerpt()).toHaveClass("reader-size-small", "reader-font-serif");
  });

  it("starts Notes with a clean passage and guides the first save and revisit", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    tap("Notes");
    expect(screen.queryByTitle("View note")).toBeNull();
    show(0.49);
    expect(screen.queryByText("Try adding a note to this sentence.")).toBeNull();
    show(0.5);
    expect(screen.getByText("Try adding a note to this sentence.")).toBeVisible();
    expect(screen.getByRole("button", { name: /Habits function/ })).toHaveAttribute("data-guide-target");
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText("Tap a sentence or select a few words.")).toBeVisible();
    tap(/Small, seemingly/);
    expect(screen.getByText("Write down your thoughts.")).toBeVisible();
    type("Try this tomorrow");
    tap("Save note");
    expect(screen.getByTitle("View note")).toHaveClass("bg-highlight-blue");
    expect(screen.getByText("Tap your note to revisit or edit it.")).toBeVisible();
    tap(/Small, seemingly/);
    expect(screen.getByText("Try this tomorrow")).toBeVisible();
    tap("Close note");
    expect(screen.queryByRole("button", { name: "Dismiss note tutorial" })).toBeNull();
  });

  it("keeps tutorial dismissal independent across reading tabs", () => {
    render(<LandingProductDemo />);
    tap("Notes");
    tap("Dismiss note tutorial");
    tap("Highlights");
    expect(screen.getByRole("button", { name: "Dismiss highlight tutorial" })).toBeVisible();
    tap("Notes");
    expect(screen.queryByRole("button", { name: "Dismiss note tutorial" })).toBeNull();
  });

  it("saves, revisits, edits and deletes a private sentence note locally", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Notes");
    tap(/Habits function/);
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
    expect(screen.getByLabelText("Your note")).toHaveValue("");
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
    expect(screen.queryByRole("blockquote")).toBeNull();
    expect(screen.getByText("Habits")).toHaveClass("bg-highlight-blue");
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

  it("keeps feedback until the last note is removed and dismisses drafts outside the editor", () => {
    render(<LandingProductDemo />);
    tap("Notes");
    const status = "Note saved for this session.";
    tap(/Breakthrough moments/);
    expect(screen.queryByText("This visit only")).toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByLabelText("Your note")).toBeNull();
    for (const sentence of [/Habits function/, /Breakthrough moments/]) {
      tap(sentence);
      type("Test");
      tap("Save note");
    }
    tap(/Breakthrough moments/);
    tap("Delete note");
    expect(screen.getByText(status)).toBeVisible();
    tap(/Habits function/);
    tap("Delete note");
    expect(screen.queryByText(status)).toBeNull();
  });

  it("resets the note when the initial selection changes", () => {
    const { rerender } = render(<LandingProductDemo />);
    tap("Notes");
    tap(/Habits function/);
    type("Old note");
    tap("Save note");
    rerender(<LandingProductDemo highlight={demo.passages[0]} />);
    tap("Notes");
    tap(/Habits function/);
    expect(screen.getByLabelText("Your note")).toHaveValue("");
  });

  function controlPanelVisibility() {
    let change: (ratio: number) => void;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(private notify: IntersectionObserverCallback, private options: IntersectionObserverInit) {}
      observe(target: Element) {
        expect(target).toHaveAttribute("id", "feature-sample");
        expect(this.options.threshold).toBe(0.5);
        change = ratio => this.notify([{ target, isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver);
      }
      disconnect() {}
    });
    return (ratio: number) => act(() => change(ratio));
  }

  it("only counts five uninterrupted seconds with at least half the demo visible", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    const line = screen.getByRole("button", { name: /Habits function/ });
    expect(screen.queryByTitle("Edit highlight")).toBeNull();
    show(0.49);
    act(() => vi.advanceTimersByTime(6000));
    expect(line).not.toHaveAttribute("data-guide-target");
    show(0.5);
    expect(screen.queryByTitle("Edit highlight")).toBeNull();
    expect(line).toHaveAttribute("data-guide-target");
    act(() => vi.advanceTimersByTime(2000));
    show(0.4);
    expect(line).not.toHaveAttribute("data-guide-target");
    show(0.6);
    act(() => vi.advanceTimersByTime(4999));
    expect(screen.getByText("Try highlighting this sentence.")).toBeVisible();
    act(() => vi.advanceTimersByTime(1));
    expect(line).not.toHaveAttribute("data-guide-target");
    expect(line).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Tap a sentence or select a few words.")).toBeVisible();
  });

  it("allows swiping the demo into view and stops the sweep on a tap", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    show(0.36);
    const panel = screen.getByRole("group", { name: "Highlights" });
    const touch = Object.assign(new Event("pointerdown", { bubbles: true }), { pointerType: "touch" });
    fireEvent(panel, touch);
    fireEvent.pointerCancel(panel);
    show(0.75);
    const line = screen.getByRole("button", { name: /Habits function/ });
    expect(line).toHaveAttribute("data-guide-target");
    fireEvent(line, touch);
    fireEvent.click(line, { detail: 1 });
    expect(line).not.toHaveAttribute("data-guide-target");
    act(() => vi.advanceTimersByTime(250));
    expect(line).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Tap your highlight to customise it.")).toBeVisible();
  });

  it("stops the sweep on pointer down and never replaces the next prompt with a stale timer", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    show(1);
    const line = screen.getByRole("button", { name: /Habits function/ });
    fireEvent.pointerDown(line);
    expect(line).not.toHaveAttribute("data-guide-target");
    fireEvent.click(line);
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByText("Tap your highlight to customise it.")).toBeVisible();
    expect(line).toHaveAttribute("aria-pressed", "true");
  });

  it("guides a real highlight through colour selection and retires after completion", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    show(1);
    const line = screen.getByRole("button", { name: /Habits function/ });
    expect(line).toHaveAttribute("data-guide-target");
    expect(screen.getByText("Try highlighting this sentence.")).toBeVisible();
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText("Tap a sentence or select a few words.")).toBeVisible();
    fireEvent.keyDown(line, { key: "Enter" });
    expect(screen.getByText("Tap your highlight to customise it.")).toBeVisible();
    expect(line).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(line, { key: " " });
    expect(screen.getByText("Choose a colour.")).toBeVisible();
    expect(screen.getByRole("button", { name: "yellow highlight" })).toHaveFocus();
    tap("blue highlight");
    expect(line).toHaveFocus();
    expect(line.querySelector("[data-start]")).toHaveClass("bg-highlight-blue");
    expect(screen.getByText(/That’s it/)).toBeVisible();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByText(/That’s it/)).toBeNull();
    tap("Notes");
    tap("Highlights");
    expect(screen.queryByRole("button", { name: "Dismiss highlight tutorial" })).toBeNull();
  });

  it("restores the deleted note and session status without overwriting later edits", () => {
    render(<LandingProductDemo />);
    tap("Notes");
    tap(/Habits function/);
    type("Revisit on Monday");
    tap("Save note");
    tap(/Habits function/);
    expect(screen.getByTitle("Delete note")).toHaveAccessibleName("Delete note");
    tap("Delete note");
    expect(screen.getByText("Note deleted.")).toBeVisible();
    expect(screen.queryByText("Note saved for this session.")).toBeNull();
    tap("Undo");
    expect(screen.getByText("Note saved for this session.")).toBeVisible();
    tap(/Habits function/);
    expect(screen.getByText("Revisit on Monday")).toBeVisible();
    tap("Delete note");
    tap(/Habits function/);
    type("New note");
    tap("Save note");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("restores the selected highlight colour and clears undo on tab change", () => {
    render(<LandingProductDemo />);
    tap(/Habits function/);
    tap(/Habits function/);
    tap("blue highlight");
    tap(/Habits function/);
    expect(screen.getByTitle("Delete highlight")).toHaveAccessibleName("Delete highlight");
    tap("Delete highlight");
    expect(screen.getByText("Highlight deleted.")).toBeVisible();
    tap("Undo");
    tap(/Habits function/);
    expect(screen.getByRole("button", { name: "blue highlight" })).toHaveAttribute("aria-pressed", "true");
    tap("Delete highlight");
    tap("Notes");
    tap("Highlights");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("returns focus to the sentence after cancelling or deleting a highlight", () => {
    render(<LandingProductDemo />);
    const line = screen.getByRole("button", { name: /Habits function/ });
    fireEvent.keyDown(line, { key: "Enter" });
    fireEvent.keyDown(line, { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("button", { name: "yellow highlight" }), { key: "Escape" });
    expect(line).toHaveFocus();
    fireEvent.keyDown(line, { key: " " });
    tap("Delete highlight");
    expect(line).toHaveFocus();
    expect(line).toHaveAttribute("aria-pressed", "false");
  });

  it("dismisses the guide without changing the open colour picker or other tabs", () => {
    render(<LandingProductDemo />);
    tap(/Habits function/);
    tap(/Habits function/);
    const dismiss = screen.getByRole("button", { name: "Dismiss highlight tutorial" });
    fireEvent.pointerDown(dismiss);
    fireEvent.click(dismiss);
    expect(screen.queryByText("Choose a colour.")).toBeNull();
    tap("purple highlight");
    tap("Notes");
    expect(screen.getByRole("button", { name: "Dismiss note tutorial" })).toBeVisible();
    tap("Highlights");
    tap(/Small, seemingly/);
    expect(screen.queryByRole("button", { name: "Dismiss highlight tutorial" })).toBeNull();
  });

  it("toggles highlights independently and keeps them across feature switches", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    const excerpt = () => within(screen.getByRole("group", { name: "Highlights" }));
    const sentences = () => within(excerpt().getByRole("group", { name: /Compounding Nature/ })).getAllByRole("button");
    const selection = () => sentences().slice(0, 3).map(button => button.getAttribute("aria-pressed"));
    expect(sentences()).toHaveLength(7);
    expect(sentences().every(line => line.getAttribute("aria-pressed") === "false")).toBe(true);
    fireEvent.click(sentences()[0]);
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
    expect(screen.getByText("Tap your highlight to customise it.")).toBeVisible();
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

  it("fades between distinct feature descriptions", () => {
    render(<LandingProductDemo />);
    const tabs = within(screen.getByRole("group", { name: "Explore Netflux features" }));
    expect(tabs.getAllByRole("button").map(button => button.textContent)).toEqual(["Highlights", "Notes", "Ask AI"]);
    for (const [name, copy] of [["Highlights", /Save the passages/], ["Notes", /Capture your thoughts/],
      ["Ask AI", /Connect ideas across/]] as const) {
      fireEvent.click(screen.getByRole("button", { name }));
      const panel = within(screen.getByRole("group", { name }));
      expect(panel.queryByRole("heading")).toBeNull();
      expect(panel.queryByText(/^Sample( conversation)?$/)).toBeNull();
      expect(screen.getByText(copy)).toHaveAttribute("aria-hidden", "false");
    }
  });

  it("guides library questions until a citation is opened and stays dismissed on restart", () => {
    vi.useFakeTimers();
    const show = controlPanelVisibility();
    render(<LandingProductDemo />);
    tap("Ask AI");
    show(0.6);
    expect(screen.getByText(/Ask questions across/)).toBeVisible();
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText(/Choose a question to see/)).toBeVisible();
    tap(libraryQuestions[0].question);
    expect(screen.queryByText(/Choose a question to see/)).toBeNull();
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByText(/Open Sources to revisit/)).toBeVisible();
    const disclosure = screen.getByText("Sources (2)");
    expect(disclosure.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(disclosure);
    fireEvent.click(within(screen.getByRole("group", { name: "Sources" })).getAllByRole("button")[0]);
    tap("Back to answer");
    expect(screen.queryByText(/Open Sources to revisit/)).toBeNull();
    tap("Restart conversation");
    expect(screen.queryByRole("button", { name: "Dismiss Ask AI tutorial" })).toBeNull();
  });

  it("shares the reader cover with the author and only labels follow-up questions", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<LandingProductDemo source={{ title: "Atomic Habits", cover_image_url: "/author.jpg" }} sampleCovers={["/other.jpg"]} />);
    const readerCover = screen.getByRole("group", { name: "Highlights" }).querySelector("img");
    expect(readerCover).toHaveAttribute("src");
    tap("Ask AI");
    expect(screen.queryByText("Try asking")).toBeNull();
    tap(libraryQuestions[0].question);
    expect(screen.getByText("Ask another question")).toBeVisible();
    tap("Ask the Author");
    const panel = screen.getByRole("group", { name: "Ask AI" });
    expect(within(panel).queryByText("Try asking")).toBeNull();
    expect(within(panel).getByText("James Clear").parentElement?.parentElement?.querySelector("img"))
      .toHaveAttribute("src", readerCover!.getAttribute("src"));
    tap(/core argument/);
    expect(within(screen.getByRole("group", { name: "Sample questions" })).getByText("Ask another question")).toBeVisible();
  });

  it("opens the sample library first, streams a reply and keeps the two conversations independent", () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Ask AI");
    expect(screen.getByRole("button", { name: "Ask My Library" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("This demo uses prewritten responses.")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(3);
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
    fireEvent.click(screen.getByText("Sources (2)"));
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
    fireEvent.click(screen.getByText("Sources (2)"));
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
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    tap("Notes");
    tap(/Habits function/);
    type("Private draft");
    tap("Save note");
    tap("Ask AI");
    let sourceGroups = 0;
    for (const prompt of libraryQuestions) {
      tap(prompt.question);
      expect(screen.getByRole("status").textContent).toBe(prompt.reply);
      fireEvent.click(screen.getAllByText(`Sources (${prompt.sources.length})`).at(-1)!);
      const groups = screen.queryAllByRole("group", { name: "Sources" });
      expect(prompt.reply).not.toMatch(/couldn.t find enough|saved evidence matching/i);
      expect(prompt.sources.length).toBeGreaterThan(0);
      sourceGroups += 1;
      expect(groups).toHaveLength(sourceGroups);
      expect(within(groups.at(-1)!).getAllByRole("button")).toHaveLength(prompt.sources.length);
      expect(screen.getByRole("region", { name: "Sample conversation" })).not.toHaveTextContent("Private draft");
    }
    expect(screen.queryByRole("group", { name: "Sample questions" })).toBeNull();
    tap("Notes");
    tap(/Habits function/);
    expect(screen.getByText("Private draft")).toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(libraryQuestions.filter(prompt => prompt.sources.length))(
    "opens each cited excerpt and returns to the answer for $question",
    prompt => {
      vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
      vi.stubGlobal("fetch", vi.fn());
      render(<LandingProductDemo />);
      tap("Ask AI");
      if (!screen.queryByRole("button", { name: prompt.question })) tap(libraryQuestions[1].question);
      tap(prompt.question);
      const thread = screen.getByRole("region", { name: "Sample conversation" });
      const status = screen.getByRole("status");
      fireEvent.click(screen.getByText(`Sources (${prompt.sources.length})`));
      const citations = within(screen.getAllByRole("group", { name: "Sources" }).at(-1)!).getAllByRole("button");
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
    expect(panel.getByText("AI persona demo.")).toBeVisible();
    expect(within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(3);
    fireEvent.click(panel.getByRole("button", { name: /core argument/ }));
    expect(panel.getByText("Thinking...")).toBeVisible();
    act(() => vi.advanceTimersByTime(1800));
    expect(panel.getByText(/^Small changes/, { selector: "p" })).not.toHaveTextContent("taking you");
    act(() => vi.advanceTimersByTime(4000));
    expect(panel.getByRole("status")).toHaveTextContent("taking you");
    tap("Notes");
    tap("Ask AI");
    expect(panel.getByText(/^Small changes/, { selector: "p" })).toBeVisible();
    fireEvent.click(panel.getByRole("button", { name: /skeptic/ }));
    expect(panel.getByText(/^Small changes/, { selector: "p" })).toBeVisible();
    fireEvent.click(panel.getByRole("button", { name: /Restart/ }));
    act(() => vi.advanceTimersByTime(6000));
    expect(within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")).toHaveLength(3);
    expect(panel.queryByText(/tiny steps/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows complete sample answers immediately for reduced motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<LandingProductDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
    tap("Ask the Author");
    const panel = within(screen.getByRole("group", { name: "Ask AI" }));
    for (const prompt of within(panel.getByRole("group", { name: "Sample questions" })).getAllByRole("button")) fireEvent.click(prompt);
    tap("Which idea matters most?");
    expect(panel.getByRole("status")).toHaveTextContent("your bookshelf");
    expect(panel.queryByText("Thinking...")).toBeNull();
  });

  it("retains free registration at the end", () => {
    render(<LandingCTA />);
    const stories = within(screen.getByRole("region", { name: "What our readers say." }));
    expect(stories.getAllByRole("figure")).toHaveLength(6);
    expect(stories.getAllByText("Sample testimonial")).toHaveLength(6);
    expect(screen.queryByText("Explore ideas from")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Keep the ideas that matter." })).toBeNull();
    const closing = within(screen.getByRole("region", { name: "You’ve explored ours. Now build yours." }));
    expect(closing.getByText("Now build yours.", { selector: "em" })).toBeVisible();
    expect(closing.getByRole("link", { name: "Create your free library" })).toHaveAttribute("href", "/login");
  });
});
