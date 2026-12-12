import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LandingProductDemo } from "@/components/ui/landing/LandingProductDemo";
import { LandingCTA } from "@/components/ui/landing/LandingFooter";
import { captureAnalyticsEvent } from "@/lib/analytics";

vi.mock("@/lib/analytics", () => ({ captureAnalyticsEvent: vi.fn() }));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("Interactive landing sample", () => {
  it("retrieves only the selected passage or its note, with no network, text analytics or persistence", () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<LandingProductDemo />);
    fireEvent.click(screen.getByRole("button", { name: /baseball cards/ }));
    fireEvent.change(screen.getByLabelText("Your note"), { target: { value: "My private thought" } });
    fireEvent.click(screen.getByRole("button", { name: "Save in demo" }));
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "garbage" } });
    fireEvent.click(screen.getByRole("button", { name: "Search sample" }));
    expect(screen.getByRole("status")).toHaveTextContent("No match");
    fireEvent.change(search, { target: { value: "  PRIVATE  " } });
    fireEvent.click(screen.getByRole("button", { name: "Search sample" }));
    expect(screen.getByText("My private thought")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Preview this interview" })).toHaveAttribute("href", expect.stringMatching(/^\/preview\//));
    expect(fetch).not.toHaveBeenCalled();
    expect(vi.mocked(captureAnalyticsEvent).mock.calls).toEqual([
      ["landing_interaction", { source: "landing", action: "demo_started" }],
      ["landing_interaction", { source: "landing", action: "demo_completed" }],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.queryByText("My private thought")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /baseball cards/ }));
    expect(screen.getByLabelText("Your note")).not.toHaveValue("My private thought");
  });

  it("offers a working search suggestion even if the note is blank", () => {
    render(<LandingProductDemo />);
    fireEvent.click(screen.getByRole("button", { name: /garbage bags/ }));
    fireEvent.change(screen.getByLabelText("Your note"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save in demo" }));
    fireEvent.click(screen.getByRole("button", { name: /Search for/ }));
    expect(screen.getByRole("heading", { name: "Back in context." })).toBeVisible();
  });

  it("retains free registration at the end", () => {
    render(<LandingCTA />);
    expect(screen.getByRole("link", { name: "Create your free library" })).toHaveAttribute("href", "/login");
  });
});
