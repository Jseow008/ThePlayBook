import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LandingDiscovery } from "@/components/ui/landing/LandingDiscovery";
import type { ContentItem } from "@/types/database";

const items = Array.from({ length: 16 }, (_, index) => ({
  id: String(index), title: "Title " + index, author: "A", type: index === 5 ? "podcast" : "book",
  audio_url: index === 0 ? "/audio.mp3" : null,
} as ContentItem));
const categories = ["Business", "Health", "Rare"].map(category => ({
  category, rawValues: [category], count: category === "Rare" ? 1 : 16,
}));
function mount(recentCount?: number | null) {
  render(<LandingDiscovery items={items} categories={categories} totalContentCount={559} recentCount={recentCount} />);
}
const response = (results: ContentItem[]) => ({ ok: true, json: async () => ({ items: results }) });
const pick = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp("^" + name) }));

afterEach(() => { vi.unstubAllGlobals(); });

describe("Landing discovery", () => {
  it("keeps the lead title, varies formats, renders one link per item and has no autoplay", () => {
    mount();
    const shelf = screen.getByRole("group", { name: "Featured reads" });
    const links = within(shelf).getAllByRole("link");
    expect(links).toHaveLength(16);
    expect(links[0]).toHaveAttribute("href", "/preview/0");
    expect(links[0]).toHaveAccessibleName(/Audio summary available/);
    expect(links[1]).toHaveAttribute("href", "/preview/5");
    expect(screen.getByText("And counting.", { selector: "em" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Pause/ })).toBeNull();
  });

  it("shows the rolling count and fetches recent titles once on demand in publication order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([items[4], items[3]])));
    mount(12);
    expect(screen.getByRole("heading", { name: "Hundreds of summaries. And counting." })).toBeVisible();
    expect(screen.getByText("12", { selector: "strong" }).parentElement).toHaveTextContent("12 added in the last 7 days");
    expect(fetch).not.toHaveBeenCalled();
    await act(async () => { pick("Recently Added"); });
    expect(fetch).toHaveBeenCalledWith("/api/landing/category-content?period=7d");
    expect(screen.getAllByRole("link", { name: /Preview/ })[0]).toHaveAttribute("href", "/preview/4");
    expect(screen.getByRole("link", { name: "Browse all" })).toHaveAttribute("href", "/browse");
    pick("All");
    fireEvent.change(screen.getByLabelText("Explore library topics"), { target: { value: "Recently Added" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Recently Added" })).toHaveAttribute("aria-pressed", "true");
  });

  it("displays a single addition without repeating the summary label", () => {
    mount(1);
    expect(screen.getByText("1", { selector: "strong" }).parentElement).toHaveTextContent("1 added in the last 7 days");
  });

  it.each([0, null])("avoids a freshness claim when the count is %s", count => {
    mount(count);
    expect(screen.queryByText(/in the last 7 days/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Recently Added" }) !== null).toBe(count !== 0);
  });

  it("shows fresh titles as guest preview cards with metadata and no NEW badge", () => {
    const recent = {
      ...items[0], category: "Business", duration_seconds: 180, published_at: new Date().toISOString(),
    };
    render(<LandingDiscovery items={[recent]} categories={[]} totalContentCount={1} />);
    const shelf = within(screen.getByRole("group", { name: "Featured reads" }));
    expect(shelf.getByRole("link", { name: /Preview Title 0.*Audio summary available/ })).toHaveAttribute("href", "/preview/0");
    expect(shelf.getByRole("heading", { name: "Title 0" })).toBeVisible();
    expect(shelf.getByText("Business")).toBeVisible();
    expect(shelf.getByText("3 min")).toBeVisible();
    expect(shelf.queryByText("NEW")).toBeNull();
    expect(shelf.queryByRole("button")).toBeNull();
  });

  it("shares the category cache between mobile and desktop and retains thin results", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(items.slice(0, 2))));
    mount();
    expect(screen.queryByRole("button", { name: /Rare/ })).toBeNull();
    await act(async () => { pick("Business"); });
    expect(screen.getAllByRole("link", { name: /Preview/ })).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Browse Business" })).toHaveAttribute("href", "/search?category=Business");
    const selector = screen.getByLabelText("Explore library topics");
    expect(selector).toHaveValue("Business");
    fireEvent.change(selector, { target: { value: "" } });
    expect(screen.getByRole("link", { name: "Browse all" })).toHaveAttribute("href", "/browse");
    fireEvent.change(selector, { target: { value: "Business" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/landing/category-content?category=Business&value=Business");
    expect(screen.getByRole("button", { name: /Business/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("ignores stale responses after a topic switch", async () => {
    let finish!: (result: ReturnType<typeof response>) => void;
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue(response(items.slice(1, 2))));
    mount();
    pick("Business");
    await act(async () => { pick("Health"); });
    await act(async () => { finish(response(items.slice(0, 1))); });
    expect(screen.getByRole("link", { name: /Preview/ })).toHaveAttribute("href", "/preview/1");
    expect(screen.getByLabelText("Explore library topics")).toHaveValue("Health");
  });

  it.each([{ ok: false }, response([])])("restores the full shelf for an unavailable topic", async result => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(result));
    mount();
    await act(async () => { pick("Business"); });
    expect(screen.getAllByRole("link", { name: /Preview/ })).toHaveLength(16);
    expect(screen.getByRole("status")).toHaveTextContent("Showing all topics");
    expect(screen.getByLabelText("Explore library topics")).toHaveValue("");
  });
});

it("loads on demand and restores the reading section and shelf focus", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    takeaways: ["First point", "Second point", "Third point"],
    sections: [{ id: "a", title: "Start", markdown_body: "Introduction" },
      { id: "b", title: "Finish", markdown_body: "Conclusion" }],
    audio: null,
  }) }));
  mount(16);
  const shelf = screen.getByRole("group", { name: "Featured reads" });
  expect(screen.queryByText(/Select a title to preview/)).toBeNull();
  const link = screen.getByRole("link", { name: /Preview Title 5/ });
  link.focus();
  fireEvent.click(link);
  await screen.findByText("First point");
  expect(screen.queryByRole("group", { name: "Featured reads" })).toBeNull();
  expect(screen.queryByText("Third point")).toBeNull();
  pick("Show all 3");
  expect(screen.getByText("Third point")).toBeVisible();
  pick("Read Summary");
  await screen.findByText("Introduction", {}, { timeout: 5000 });
  pick("Appearance");
  pick("Sepia");
  pick("Sans");
  pick("Close Appearance");
  fireEvent.click(screen.getByRole("button", { name: /Finish/ }));
  expect(screen.getByText("Conclusion")).toBeVisible();
  pick("Back to preview");
  pick("Read Summary");
  expect(await screen.findByText("Conclusion")).toBeVisible();
  pick("Back to preview");
  pick("All titles");
  expect(link).toHaveFocus();
  expect(shelf.querySelector("[data-preview-cue]")).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("link", { name: /Preview Title 0/ }));
  await screen.findByText("First point");
  pick("Read Summary");
  expect(await screen.findByText("Introduction")).toBeVisible();
  expect(screen.getByRole("group", { name: "Summary reader" })).toHaveClass("reader-sepia");
  expect(screen.getByText("Introduction").closest(".reader-font-sans")).toBeTruthy();
});

it("offers a full preview and a way back if loading fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  mount();
  fireEvent.click(screen.getByRole("link", { name: /Preview Title 5/ }));
  expect(await screen.findByRole("link", { name: "Open full preview" })).toHaveAttribute("href", "/preview/5");
  pick("All titles");
  expect(screen.getByRole("group", { name: "Featured reads" })).toBeVisible();
});

it("uses catalogue metadata throughout the shelf, preview and reader", async () => {
  const video = { ...items[0], id: "8daee1e0-576f-4efa-8896-ae12c8554710",
    type: "video", title: "We Will Not Bow", category: "Christianity", duration_seconds: 360 } as ContentItem;
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    takeaways: [], sections: [{ id: "s", title: "A long section title", markdown_body: "Body" }], audio: null,
  }) }));
  render(<LandingDiscovery items={[video]} categories={[]} totalContentCount={1} />);
  expect(screen.getByText("video")).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: /Preview We Will Not Bow/ }));
  const preview = await screen.findByRole("group", { name: "Summary preview" });
  expect(preview.querySelector("small")).toHaveTextContent("video · Christianity");
  expect(within(preview).getByText("6 min read")).toBeVisible();
  pick("Read Summary");
  const reader = await screen.findByRole("group", { name: "Summary reader" });
  expect(reader.querySelector("small")?.textContent).toBe("video · Christianity");
  expect(within(reader).getByText("6 min read")).toBeVisible();
  expect(within(reader).getByText("1 section")).toBeVisible();
  expect(within(reader).queryByText("Audio")).toBeNull();
  expect(within(reader).getByRole("button", { name: /01 A long section title/ })).toHaveAttribute("aria-current", "step");
});

it("cues only the first card and clears the cue when its animation ends", () => {
  mount();
  const shelf = screen.getByRole("group", { name: "Featured reads" });
  expect(shelf.querySelectorAll("[data-preview-cue]")).toHaveLength(1);
  const first = shelf.firstElementChild!;
  expect(first).toHaveAttribute("data-preview-cue");
  fireEvent.animationEnd(first);
  expect(first).not.toHaveAttribute("data-preview-cue");
});

it("cancels the cue immediately on catalogue interaction", () => {
  mount();
  const first = screen.getByRole("group", { name: "Featured reads" }).firstElementChild!;
  expect(first).toHaveAttribute("data-preview-cue");
  fireEvent.click(screen.getByRole("button", { name: "All" }));
  expect(first).not.toHaveAttribute("data-preview-cue");
});

it("skips the cue for reduced motion", () => {
  const media = window.matchMedia;
  vi.stubGlobal("matchMedia", (query: string) => ({ ...media(query), matches: query.includes("reduced-motion") }));
  mount();
  expect(screen.getByRole("group", { name: "Featured reads" }).querySelector("[data-preview-cue]")).toBeNull();
});

it("ignores stationary hover during scrolling but yields to mouse movement", () => {
  mount();
  const shelf = screen.getByRole("group", { name: "Featured reads" });
  const first = shelf.firstElementChild!;
  const second = within(shelf).getAllByRole("link")[1];
  fireEvent.pointerOver(second);
  fireEvent.pointerMove(second, { pointerType: "mouse", movementX: 0, movementY: 0 });
  expect(first).toHaveAttribute("data-preview-cue");
  fireEvent(second, Object.assign(new Event("pointermove", { bubbles: true }), {
    pointerType: "mouse", movementX: 5, movementY: 0,
  }));
  expect(first).toHaveAttribute("data-preview-cue", "paused");
  fireEvent.pointerLeave(shelf);
  expect(first).toHaveAttribute("data-preview-cue", "running");
  fireEvent.scroll(shelf);
  expect(first).not.toHaveAttribute("data-preview-cue");
});

it("pauses outside the viewport and never restarts after selecting a filter", () => {
  let notify!: (ratio: number) => void;
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void, options?: IntersectionObserverInit) {
      if (options?.threshold !== 0.5) return;
      notify = ratio => callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  mount();
  const first = screen.getByRole("group", { name: "Featured reads" }).firstElementChild!;
  notify(0.3);
  expect(first).not.toHaveAttribute("data-preview-cue");
  notify(0.8);
  expect(first).toHaveAttribute("data-preview-cue", "running");
  notify(0);
  expect(first).toHaveAttribute("data-preview-cue", "paused");
  notify(1);
  expect(first).toHaveAttribute("data-preview-cue", "running");
  pick("All");
  notify(1);
  expect(first).not.toHaveAttribute("data-preview-cue");
});
