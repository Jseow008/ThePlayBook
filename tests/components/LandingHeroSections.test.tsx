import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HeroSection, LandingHeader } from "@/components/ui/landing/LandingHeroSections";
import { captureAnalyticsEvent } from "@/lib/analytics";

vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

describe("Landing hero", () => {
  it("preserves sign-in and gives guests a direct path to the catalogue and interactive example", () => {
    render(<><LandingHeader /><HeroSection /></>);
    expect(screen.queryByRole("link", { name: "How it works" })).toBeNull();
    expect(screen.getByRole("link", { name: "Browse" })).toHaveAttribute("href", "/browse");
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName("Two hours of content. Under ten minutes.");
    expect(screen.getByText("Read or listen to summaries of books, podcasts and sermons. Build a personal library of highlights, notes and ideas you can ask questions about.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Explore the library" })).toHaveAttribute("href", "/browse");
    expect(screen.getByRole("link", { name: "Try it yourself" })).toHaveAttribute("href", "#how-it-works");
    expect(screen.getByRole("button", { name: "Watch the introduction 0:59" }).querySelector("img")).toHaveAttribute("src", "/films/intro-v4.webp");
  });

  it("only mounts the captioned film on request and releases it on close", () => {
    const { container } = render(<HeroSection hasDiscovery />);
    const dialog = container.querySelector("dialog")!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; fireEvent(dialog, new Event("close")); };
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Watch/ }));
    const captions = container.querySelector('track[kind="captions"][srclang="en"]');
    expect(captions).toHaveAttribute("src", "/films/intro-v6.vtt");
    expect(captions).not.toHaveAttribute("default");
    const video = container.querySelector("video")!;
    expect(video).toHaveAttribute("src", "/films/intro-v6.mp4");
    fireEvent.click(screen.getByRole("button", { name: "Close introduction" }));
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Watch/ }));
    const reopened = container.querySelector("video")!;
    fireEvent.playing(reopened);
    fireEvent.playing(reopened);
    fireEvent.ended(reopened);
    expect(captureAnalyticsEvent).toHaveBeenCalledTimes(2);
    const end = within(dialog);
    expect(end.getByRole("heading", { name: "Ready to explore?" })).toBeVisible();
    expect(end.getByRole("link", { name: "Explore the library" })).toHaveAttribute("href", "/browse");
    const demo = end.getByRole("link", { name: "Try it yourself" });
    expect(demo).toHaveFocus();
    expect(demo).toHaveAttribute("href", "#featured-reads");
    fireEvent.click(screen.getByRole("button", { name: "Replay video" }));
    expect(demo).not.toBeInTheDocument();
    const replay = container.querySelector("video")!;
    expect(replay).toHaveAttribute("autoplay");
    expect(replay.querySelector("track")).not.toHaveAttribute("default");
    fireEvent.playing(replay);
    fireEvent.ended(replay);
    expect(captureAnalyticsEvent).toHaveBeenCalledTimes(4);
    fireEvent.click(end.getByRole("link", { name: "Try it yourself" }));
    expect(dialog.open).toBe(false);
  });
});
