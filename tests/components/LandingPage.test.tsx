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
