import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ReaderSyncStatus } from "@/components/reader/ReaderSyncStatus";

const { state } = vi.hoisted(() => ({ state: {
    status: "unavailable",
    recovery: { attention: [] as Array<{
        id: string; itemId: string; localCompleted: number; serverCompleted: number;
        localIsCompleted: boolean; serverIsCompleted: boolean; canReapply: boolean;
        localHasProgress: boolean; serverHasProgress: boolean; isBookmarked: boolean; serverIsBookmarked: boolean;
    }> },
    retryHydration: vi.fn(),
    reapplyIntent: vi.fn(async () => {}),
    getItemSyncStatus: vi.fn(() => state.status),
} }));

vi.mock("@/hooks/useReadingProgress", () => ({ useReadingProgress: () => state }));

beforeEach(() => {
    vi.clearAllMocks();
    state.status = "unavailable";
    state.recovery.attention = [];
});

it("keeps failed refresh visibly actionable", () => {
    const view = render(<ReaderSyncStatus itemId="article" hasProgress saveQueued={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("Last known progress");
    fireEvent.click(screen.getByRole("button", { name: "Refresh library" }));
    expect(state.retryHydration).toHaveBeenCalledOnce();
    view.rerender(<ReaderSyncStatus itemId="article" hasProgress saveQueued={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("Last known progress");
});

it("shows both versions before offering an explicit reapply", () => {
    state.status = "needs_review";
    state.recovery.attention = [{
        id: "intent", itemId: "article", localCompleted: 12, serverCompleted: 0,
        localIsCompleted: true, serverIsCompleted: false, canReapply: true,
        localHasProgress: true, serverHasProgress: false, isBookmarked: false, serverIsBookmarked: false,
    }];
    render(<ReaderSyncStatus itemId="article" hasProgress={false} saveQueued={false} />);
    expect(screen.queryByRole("button", { name: "Apply device progress" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Review change" }));
    expect(screen.getByRole("status")).toHaveTextContent("Your device: not in My List; 12 sections complete");
    expect(screen.getByRole("status")).toHaveTextContent("Library at last check: not in My List; no reading progress");
    fireEvent.click(screen.getByRole("button", { name: "Apply device progress" }));
    expect(state.reapplyIntent).toHaveBeenCalledWith("intent");
});

it.each(["guest", "saved", "pending"])("does not announce a buffered edit as durable (%s)", status => {
    state.status = status;
    const view = render(<ReaderSyncStatus itemId="article" hasProgress saveQueued />);
    expect(screen.getByRole("status")).toHaveTextContent("Saving");
    expect(screen.getByRole("status")).not.toHaveTextContent(/saved|on this device/i);
    view.rerender(<ReaderSyncStatus itemId="article" hasProgress saveQueued={false} />);
    expect(screen.getByRole("status")).toHaveTextContent(status === "guest" ? "Progress saved on this device"
        : status === "pending" ? "Pending sync" : "Saved");
});

it("distinguishes a failed first save from a cached copy or a pending upload", () => {
    state.status = "storage_error";
    const view = render(<ReaderSyncStatus itemId="article" hasProgress={false} saveQueued={false} />);
    expect(screen.getByRole("status")).toHaveTextContent("Needs attention");
    state.status = "unavailable";
    view.rerender(<ReaderSyncStatus itemId="article" hasProgress={false} saveQueued />);
    expect(screen.getByRole("status")).toHaveTextContent("Not saved");
    expect(screen.getByRole("status")).not.toHaveTextContent(/on this device|has a progress copy/);
    expect(screen.getByRole("button", { name: "Refresh library" })).toBeEnabled();
});

it("lets the reader retry a refused device write without leaving the article", () => {
    state.status = "storage_error";
    const retry = vi.fn();
    render(<ReaderSyncStatus itemId="article" hasProgress={false} saveQueued={false} retrySave={retry} />);
    const retryButton = screen.getByRole("button", { name: "Retry save" });
    expect(retryButton).toHaveClass("min-h-11", "min-w-11");
    fireEvent.click(retryButton);
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link")).toBeNull();
});
