import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "@/components/ui/LandingPage";
import { trackedShows } from "@/lib/landing-podcasts";
import type { ContentItem } from "@/types/database";

vi.mock("next/font/google", () => ({
  Instrument_Serif: () => ({ variable: "landing-hero-font" }),
}));

describe("Landing page shell", () => {
  it("leaves the invitation, demo and navigation usable without catalogue results", () => {
    render(<LandingPage featuredItems={[]} categories={[]} totalContentCount={0} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
    expect(screen.getByRole("region", { name: /Go beyond the summary/ })).toBeVisible();
    expect(screen.getByRole("link", { name: "Scroll to demo" })).toHaveAttribute("href", "#how-it-works");
    expect(screen.getByRole("link", { name: "Back to top" })).toHaveAttribute("href", "#landing-top");
    expect(screen.queryByRole("region", { name: "Explore the library" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Footer navigation" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Explore the library" })).toHaveAttribute("href", "/browse");
  });

  it("keeps the demos together before channels, authors and registration", () => {
    const items = [{ id: "a", title: "First read" }] as ContentItem[];
    render(<LandingPage featuredItems={items} shows={trackedShows.slice(0, 1)} authors={[{ name: "James Clear", books: [{ id: "a", title: "Atomic Habits" }] }]} categories={[]} totalContentCount={559} />);
    const library = screen.getByRole("region", { name: "Explore the library" });
    expect(library.parentElement).toBe(screen.getByRole("main"));
    expect(within(library).getByRole("heading", { level: 2, name: "Hundreds of summaries. And counting." })).toBeVisible();
    const demo = screen.getByRole("region", { name: /Go beyond the summary/ });
    const channels = screen.getByRole("region", { name: "Channels we follow" });
    const authors = screen.getByRole("region", { name: "Authors in our library" });
    expect(library.nextElementSibling).toBe(demo);
    expect(demo.nextElementSibling).toBe(channels.parentElement);
    expect(channels.nextElementSibling).toBe(authors);
    expect(authors.compareDocumentPosition(screen.getByRole("link", { name: "Create your free library" })))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(channels).getByRole("heading", { level: 2, name: "Channels we follow" })).toHaveClass("sr-only");
    expect(within(authors).getByRole("heading", { level: 2, name: "Authors in our library" })).toHaveClass("sr-only");
    const authorsEmphasis = within(authors).getByText("Different perspectives.", { selector: "em" });
    expect(authorsEmphasis).toBeVisible();
    expect(authorsEmphasis.parentElement?.textContent).toBe("Different authors. Different perspectives.");
    const dialog = authors.querySelector("dialog")!;
    dialog.showModal = () => dialog.setAttribute("open", "");
    fireEvent.click(within(authors).getByRole("button", { name: "James Clear" }));
    expect(within(authors).getByRole("link", { name: "Atomic Habits" })).toHaveAttribute("href", "/preview/a");
    const podcastsEmphasis = within(channels).getByText("we summarise.", { selector: "em" });
    expect(podcastsEmphasis).toBeVisible();
    expect(podcastsEmphasis.parentElement?.textContent).toBe("When they publish, we summarise.");
  });

  it("keeps hero links on the demo when only channels are available", () => {
    render(<LandingPage featuredItems={[]} categories={[]} shows={trackedShows.slice(0, 1)} totalContentCount={0} />);
    expect(screen.getByRole("region", { name: "Channels we follow" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Scroll to demo" })).toHaveAttribute("href", "#how-it-works");
    expect(screen.getByRole("link", { name: "Try it yourself" })).toHaveAttribute("href", "#how-it-works");
  });

  it.each([
    [60, "1 min"],
    [359, "6 min"],
    [480, "8 min"],
  ] as const)("keeps the headline fixed and shows the duration in the library (%i seconds)", (seconds, time) => {
    const items = [
      { id: "first", title: "No duration", duration_seconds: null },
      { id: "lead", title: "Featured title", author: "Writer", duration_seconds: seconds, audio_url: "/audio.mp3" },
      { id: "other", title: "Next book", duration_seconds: 180 },
    ] as ContentItem[];
    const { container } = render(<LandingPage featuredItems={items} categories={[]} totalContentCount={3} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName("Two hours of content. Under ten minutes.");
    expect(screen.getByRole("link", { name: "Scroll to summaries" })).toHaveAttribute("href", "#featured-reads");
    const pick = within(screen.getByTestId("featured-reads-carousel")).getByRole("link", { name: /Preview Featured title/ });
    expect(pick).toHaveAttribute("href", "/preview/lead");
    expect(screen.getByText(time)).toBeVisible();
    expect(pick).toHaveAccessibleName(/Audio summary available/);
    expect(container.querySelectorAll('a[href="/preview/lead"]')).toHaveLength(1);
    expect(screen.getByTestId("featured-reads-carousel").querySelectorAll("a")).toHaveLength(3);
  });

  it("handles a single read-only title and avoids promising audio", () => {
    const items = [{ id: "a", title: "First read", duration_seconds: 240, audio_url: " " }] as ContentItem[];
    render(<LandingPage featuredItems={items} categories={[]} totalContentCount={1} />);
    expect(screen.getByRole("link", { name: /Preview First read/ })).not.toHaveAccessibleName(/Audio summary available/);
    expect(screen.getByTestId("featured-reads-carousel")).toBeVisible();
  });

  it("keeps invalid durations and titles displaying ten minutes or more off the hero", () => {
    const items = [0, -360, NaN, Infinity, 599, 600, 3600].map((duration_seconds, i) =>
      ({ id: String(i), title: "Read " + i, duration_seconds } as ContentItem));
    render(<LandingPage featuredItems={items} categories={[]} totalContentCount={5} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName("Two hours of content. Under ten minutes.");
    expect(screen.getByTestId("featured-reads-carousel").querySelectorAll("a")).toHaveLength(items.length);
  });

  it("includes the real preview links in server HTML exactly once without JS or a player", () => {
    const items = Array.from({ length: 16 }, (_, i) => ({ id: String(i), title: "Read " + i, type: "book" } as ContentItem));
    const html = renderToStaticMarkup(<LandingPage featuredItems={items} categories={[]} totalContentCount={16} />);
    expect(html.match(/href="\/preview\/\d+"/g)).toHaveLength(16);
    expect(html).not.toContain("<video");
  });
});
