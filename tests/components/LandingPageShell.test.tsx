import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "@/components/ui/LandingPage";
import type { ContentItem } from "@/types/database";

vi.mock("next/font/google", () => ({
  Instrument_Serif: () => ({ variable: "landing-hero-font" }),
}));

describe("Landing page shell", () => {
  it("leaves the invitation, demo and navigation usable without catalogue results", () => {
    render(<LandingPage featuredItems={[]} categories={[]} totalContentCount={0} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
    expect(screen.getByRole("region", { name: /Try Netflux/ })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Explore the library" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Footer navigation" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Explore the library" })).toHaveAttribute("href", "/browse");
  });

  it("includes the real preview links in server HTML exactly once without JS or a player", () => {
    const items = Array.from({ length: 16 }, (_, i) => ({ id: String(i), title: "Read " + i, type: "book" } as ContentItem));
    const html = renderToStaticMarkup(<LandingPage featuredItems={items} categories={[]} totalContentCount={16} />);
    expect(html.match(/href="\/preview\/\d+"/g)).toHaveLength(16);
    expect(html).not.toContain("<video");
  });
});
