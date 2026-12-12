import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LandingPodcasts } from "@/components/ui/landing/LandingPodcasts";
import { trackedShows } from "@/lib/landing-podcasts";

afterEach(() => vi.unstubAllGlobals());

it("loads episodes on demand and retries without losing previously loaded items", async () => {
  const result = (id: number) => ({ ok: true, json: async () => ({
    episodes: [{ id, title: "Episode " + id, duration_seconds: 120, author: "Andrew Huberman" }],
    more: id === 1,
  }) });
  const fetcher = vi.fn().mockResolvedValueOnce(result(1)).mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce(result(2));
  vi.stubGlobal("fetch", fetcher);
  const prototype = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptor(prototype, "showModal");
  Object.defineProperty(prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) { this.open = true; },
  });
  try {
    render(<LandingPodcasts shows={[trackedShows[1]]} />);
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "View Huberman Lab summaries" }));
    expect(await screen.findByRole("link", { name: /Episode 1/ })).toHaveAttribute("href", "/preview/1");
    expect(fetcher.mock.calls[0][0]).toBe("/api/landing/podcasts?show=huberman&page=0");
    fireEvent.click(screen.getByText("Show more summaries"));
    fireEvent.click(await screen.findByText("Try again"));
    expect(await screen.findByRole("link", { name: /Episode 2/ })).toHaveAttribute("href", "/preview/2");
    expect(screen.getByText("Episode 1")).toBeVisible();
    expect(fetcher.mock.calls[2][0]).toBe("/api/landing/podcasts?show=huberman&page=1");
    expect(screen.queryByText("Show more summaries")).toBeNull();
  } finally {
    if (original) Object.defineProperty(prototype, "showModal", original);
    else Reflect.deleteProperty(prototype, "showModal");
  }
});

it("omits expansion for four channels and toggles the full grid without fetching", () => {
  vi.stubGlobal("fetch", vi.fn());
  const { rerender } = render(<LandingPodcasts shows={trackedShows.slice(0, 4)} />);
  expect(screen.queryByRole("button", { name: "Show all channels" })).toBeNull();
  rerender(<LandingPodcasts shows={[...trackedShows]} />);
  const grid = document.getElementById("podcast-shows")!;
  expect(grid.children).toHaveLength(7);
  const toggle = screen.getByRole("button", { name: "Show all channels" });
  expect(toggle).toHaveAttribute("aria-controls", grid.id);
  expect(grid).toHaveAttribute("data-expanded", "false");
  fireEvent.click(toggle);
  expect(toggle).toHaveAccessibleName("Show fewer channels");
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(grid).toHaveAttribute("data-expanded", "true");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(grid).toHaveAttribute("data-expanded", "false");
  expect(fetch).not.toHaveBeenCalled();
});

it("uses local lazy covers only for channels with supplied artwork", () => {
  const { container } = render(<LandingPodcasts shows={[...trackedShows]} />);
  const covers = Array.from(container.querySelectorAll("img"));
  expect(covers).toHaveLength(5);
  for (const slug of ["diary", "huberman", "knowledge", "acquired", "modern"]) {
    const show = trackedShows.find(item => item.slug === slug)!;
    const button = screen.getByRole("button", { name: `View ${show.name} summaries` });
    const cover = button.querySelector("img");
    expect(cover).toHaveAttribute("src", `/images/landing/channels/${slug}.webp`);
    expect(cover).toHaveAttribute("loading", "lazy");
    expect(cover).toHaveAttribute("alt", "");
  }
});
