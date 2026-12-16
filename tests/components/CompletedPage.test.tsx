import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CompletedPage from "@/app/(public)/library/completed/page";
import type { ContentItem } from "@/types/database";

const mockUseReadingProgress = vi.fn();
const mockUseBatchContentItems = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockUseReflections = vi.fn();
const mockReflectionComposer = vi.fn(
    ({ isOpen, contentTitle }: { isOpen: boolean; contentTitle: string }) => (
        isOpen ? <div role="dialog">Reflection for {contentTitle}</div> : null
    )
);
const mockContentCard = vi.fn(
    ({
        item,
        removeLabel,
        onRemove,
        secondaryRemoveLabel,
        onSecondaryRemove,
        showCompletedBadge,
        showDesktopQuickActions,
        titleDensity,
        reflectionState,
        onReflectionClick,
    }: {
        item: ContentItem;
        removeIcon?: "archive" | "trash";
        removeLabel?: string;
        onRemove?: (id: string) => void;
        secondaryRemoveLabel?: string;
        onSecondaryRemove?: (id: string) => void;
        showRemoveMenu?: boolean;
        showCompletedBadge?: boolean;
        showDesktopQuickActions?: boolean;
        titleDensity?: "default" | "app-compact";
        reflectionState?: "empty" | "saved";
        onReflectionClick?: () => void;
    }) => (
        <div>
            <span>{`${showCompletedBadge ? "completed" : "plain"}:${titleDensity ?? "default"}:${showDesktopQuickActions ? "quick-actions" : "no-quick-actions"}:${item.title}`}</span>
            {onRemove ? (
                <button onClick={() => onRemove(item.id)}>
                    {removeLabel ?? "Remove"}
                </button>
            ) : null}
            {onSecondaryRemove ? (
                <button onClick={() => onSecondaryRemove(item.id)}>
                    {secondaryRemoveLabel ?? "Secondary remove"}
                </button>
            ) : null}
            {onReflectionClick ? (
                <button onClick={onReflectionClick}>
                    {reflectionState === "saved" ? "Edit reflection" : "Write reflection"}
                </button>
            ) : null}
        </div>
    )
);

vi.mock("next/link", () => ({
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock("@/hooks/useReadingProgress", () => ({
    useReadingProgress: () => mockUseReadingProgress(),
}));

vi.mock("@/hooks/use-content-queries", () => ({
    useBatchContentItems: (...args: unknown[]) => mockUseBatchContentItems(...args),
}));

vi.mock("@/hooks/useReflections", () => ({
    useReflections: () => mockUseReflections(),
}));

vi.mock("@/components/reader/ReflectionComposer", () => ({
    ReflectionComposer: (props: { isOpen: boolean; contentTitle: string }) => mockReflectionComposer(props),
}));

vi.mock("@/components/ui/ContentCard", () => ({
    ContentCard: (props: {
        item: ContentItem;
        removeIcon?: "archive" | "trash";
        removeLabel?: string;
        onRemove?: (id: string) => void;
        secondaryRemoveLabel?: string;
        onSecondaryRemove?: (id: string) => void;
        showRemoveMenu?: boolean;
        showCompletedBadge?: boolean;
        showDesktopQuickActions?: boolean;
        titleDensity?: "default" | "app-compact";
    }) => mockContentCard(props),
}));

vi.mock("sonner", () => ({
    toast: {
        success: (...args: unknown[]) => mockToastSuccess(...args),
        error: (...args: unknown[]) => mockToastError(...args),
    },
}));

describe("CompletedPage", () => {
    const item: ContentItem = {
        id: "22222222-2222-2222-2222-222222222222",
        title: "Atomic Habits",
        type: "book",
        status: "verified",
        quick_mode_json: null,
        duration_seconds: 1800,
        author: "James Clear",
        cover_image_url: null,
        hero_image_url: null,
        category: "Productivity",
        is_featured: false,
        narration_completed_at: null,
        narration_error: null,
        narration_progress_at: null,
        narration_segments_completed: 0,
        narration_segments_total: null,
        narration_requested_at: null,
        narration_started_at: null,
        narration_generated_by: null,
        narration_requested_by: null,
        narration_voice: null,
        narration_status: "completed",
        series_id: null,
        series_order: null,
        embedding: null,
        audio_url: null,
        source_url: null,
        created_at: "2026-03-01T00:00:00Z",
        published_at: "2026-03-01T00:00:00Z",
        content_updated_at: null,
        updated_at: "2026-03-01T00:00:00Z",
        deleted_at: null,
        isbn: null,
        update_source_id: null,
        reading_revision: null,
    };

    beforeEach(() => {
        mockContentCard.mockClear();
        mockToastSuccess.mockClear();
        mockToastError.mockClear();
        mockReflectionComposer.mockClear();
        mockUseReflections.mockReturnValue({ data: [] });
        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList: vi.fn(),
            completedIds: [item.id],
            getProgress: vi.fn(() => null),
            isLoaded: true,
            removeFromHistory: vi.fn(() => Promise.resolve(true)),
            refresh: vi.fn(),
            removeFromProgress: vi.fn(),
            restoreProgressListArchive: vi.fn(),
            storageScope: "guest",
        });
        mockUseBatchContentItems.mockReturnValue({
            data: [item],
            isError: false,
            isLoading: false,
            isSuccess: true,
            refetch: vi.fn(),
        });
    });

    it("groups completed-card history actions in a compact menu", () => {
        render(<CompletedPage />);

        expect(screen.getByText("completed:app-compact:quick-actions:Atomic Habits")).toBeInTheDocument();
        expect(screen.getByRole("status", { name: "Showing 1 of 1 completed item" })).toHaveTextContent("1 item");
        expect(mockContentCard).toHaveBeenCalledWith(
            expect.objectContaining({
                item,
                removeIcon: "archive",
                removeLabel: "Hide from Completed",
                secondaryRemoveLabel: "Remove from reading history",
                showRemoveMenu: true,
                showCompletedBadge: true,
                showDesktopQuickActions: true,
                titleDensity: "app-compact",
                reflectionState: "empty",
                onReflectionClick: expect.any(Function),
            })
        );
    });

    it("keeps shown and total counts clear through filtering, no matches and clearing", () => {
        const podcast = { ...item, id: "podcast-1", title: "Different perspectives", type: "podcast" as const };
        const progress = mockUseReadingProgress();
        mockUseReadingProgress.mockReturnValue({ ...progress, completedIds: [item.id, podcast.id] });
        mockUseBatchContentItems.mockReturnValue({ data: [item, podcast], isError: false, isLoading: false, refetch: vi.fn() });
        render(<CompletedPage />);

        expect(screen.getByRole("status", { name: "Showing 2 of 2 completed items" })).toHaveTextContent("2 items");
        fireEvent.click(screen.getByRole("button", { name: "podcast" }));
        expect(screen.getByRole("status", { name: "Showing 1 of 2 completed items" })).toHaveTextContent("1 of 2 shown");
        expect(screen.queryByText("completed:app-compact:quick-actions:Atomic Habits")).not.toBeInTheDocument();
        expect(screen.getByText("completed:app-compact:quick-actions:Different perspectives")).toBeInTheDocument();
        fireEvent.change(screen.getByRole("combobox", { name: "Sort library items" }), { target: { value: "oldest" } });
        expect(screen.getByRole("status", { name: "Showing 1 of 2 completed items" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "video" }));
        expect(screen.getByRole("status", { name: "Showing 0 of 2 completed items" })).toHaveTextContent("0 of 2 shown");
        expect(screen.getByText("No items match this filter.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
        expect(screen.getByRole("status", { name: "Showing 2 of 2 completed items" })).toHaveTextContent("2 items");
        expect(screen.getByRole("combobox", { name: "Sort library items" })).toHaveValue("oldest");
    });

    it("does not count unavailable completed records as displayed cards", () => {
        const progress = mockUseReadingProgress();
        mockUseReadingProgress.mockReturnValue({ ...progress, completedIds: [item.id, "unavailable-1"] });
        render(<CompletedPage />);
        expect(screen.getByRole("status", { name: "Showing 1 of 2 completed items" })).toHaveTextContent("1 of 2 shown");
    });

    it("does not present a failed load as zero results", () => {
        const refetch = vi.fn();
        mockUseBatchContentItems.mockReturnValue({ data: [], isError: true, isLoading: false, refetch });
        render(<CompletedPage />);
        expect(screen.queryByRole("status", { name: /Showing/ })).not.toBeInTheDocument();
        expect(screen.getByText("Your completion history is still saved. Try again in a moment.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(refetch).toHaveBeenCalledOnce();
    });

    it("opens the reflection composer from a completed card and supplies any saved reflection", () => {
        mockUseReflections.mockReturnValue({
            data: [{
                id: "reflection-1",
                content_item_id: item.id,
                reflection_text: "Protect the habit.",
                prompt: "What idea do you want to remember from this?",
                user_id: "user-1",
                created_at: "2026-03-02T00:00:00Z",
                updated_at: null,
                content_item: null,
            }],
        });

        render(<CompletedPage />);

        expect(mockContentCard).toHaveBeenCalledWith(expect.objectContaining({ reflectionState: "saved" }));
        fireEvent.click(screen.getByRole("button", { name: "Edit reflection" }));

        expect(screen.getByRole("dialog")).toHaveTextContent("Reflection for Atomic Habits");
        expect(mockReflectionComposer).toHaveBeenLastCalledWith(expect.objectContaining({
            contentId: item.id,
            existingReflection: expect.objectContaining({ id: "reflection-1" }),
        }));
    });

    it("archives cards from Completed without deleting progress", () => {
        const archiveFromProgressList = vi.fn();
        const removeFromProgress = vi.fn();
        const restoreProgressListArchive = vi.fn();

        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList,
            completedIds: [item.id],
            getProgress: vi.fn(() => null),
            isLoaded: true,
            removeFromHistory: vi.fn(() => Promise.resolve(true)),
            refresh: vi.fn(),
            removeFromProgress,
            restoreProgressListArchive,
            storageScope: "guest",
        });

        render(<CompletedPage />);

        fireEvent.click(screen.getByRole("button", { name: "Hide from Completed" }));

        expect(archiveFromProgressList).toHaveBeenCalledWith(item.id, "completed");
        expect(removeFromProgress).not.toHaveBeenCalled();
        expect(mockToastSuccess).toHaveBeenCalledWith("Archived from List", {
            action: {
                label: "Undo",
                onClick: expect.any(Function),
            },
        });

        const toastOptions = mockToastSuccess.mock.calls[0][1] as { action: { onClick: () => void } };
        toastOptions.action.onClick();

        expect(restoreProgressListArchive).toHaveBeenCalledWith(item.id, "completed");
    });

    it("removes completed cards from history after confirmation", async () => {
        const archiveFromProgressList = vi.fn();
        const removeFromHistory = vi.fn(() => Promise.resolve(true));

        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList,
            completedIds: [item.id],
            getProgress: vi.fn(() => null),
            isLoaded: true,
            removeFromHistory,
            refresh: vi.fn(),
            removeFromProgress: vi.fn(),
            restoreProgressListArchive: vi.fn(),
            storageScope: "guest",
        });

        render(<CompletedPage />);

        fireEvent.click(screen.getByRole("button", { name: "Remove from reading history" }));
        const dialog = screen.getByRole("dialog", { name: "Remove from history?" });
        expect(dialog).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveClass("touch-target-44");
        expect(within(dialog).getByRole("button", { name: "Remove from history" })).toHaveClass("touch-target-44");

        fireEvent.click(within(dialog).getByRole("button", { name: "Remove from history" }));

        await waitFor(() => {
            expect(removeFromHistory).toHaveBeenCalledWith(item.id, {
                deleteNotesAndHighlights: false,
            });
        });
        expect(archiveFromProgressList).not.toHaveBeenCalled();
    });

    it("can remove notes and highlights with history", async () => {
        const removeFromHistory = vi.fn(() => Promise.resolve(true));

        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList: vi.fn(),
            completedIds: [item.id],
            getProgress: vi.fn(() => null),
            isLoaded: true,
            removeFromHistory,
            refresh: vi.fn(),
            removeFromProgress: vi.fn(),
            restoreProgressListArchive: vi.fn(),
            storageScope: "guest",
        });

        render(<CompletedPage />);

        fireEvent.click(screen.getByRole("button", { name: "Remove from reading history" }));
        const dialog = screen.getByRole("dialog", { name: "Remove from history?" });
        fireEvent.click(within(dialog).getByRole("checkbox", { name: /Also delete notes and highlights/ }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove from history" }));

        await waitFor(() => {
            expect(removeFromHistory).toHaveBeenCalledWith(item.id, {
                deleteNotesAndHighlights: true,
            });
        });
    });

    it("keeps loading chrome stable before completed items hydrate", () => {
        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList: vi.fn(),
            completedIds: [],
            getProgress: vi.fn(() => null),
            isLoaded: false,
            removeFromHistory: vi.fn(() => Promise.resolve(true)),
            refresh: vi.fn(),
            removeFromProgress: vi.fn(),
            restoreProgressListArchive: vi.fn(),
            storageScope: "guest",
        });
        mockUseBatchContentItems.mockReturnValue({
            data: [],
            isError: false,
            isLoading: false,
            isSuccess: false,
            refetch: vi.fn(),
        });

        const { container } = render(<CompletedPage />);

        expect(screen.queryByText("No completed content yet")).not.toBeInTheDocument();
        expect(screen.queryByRole("status", { name: /Showing/ })).not.toBeInTheDocument();
        expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    });

    it("uses content-type-neutral copy when Completed is empty", () => {
        mockUseReadingProgress.mockReturnValue({
            archiveFromProgressList: vi.fn(),
            completedIds: [],
            getProgress: vi.fn(() => null),
            isLoaded: true,
            removeFromHistory: vi.fn(() => Promise.resolve(true)),
            refresh: vi.fn(),
            removeFromProgress: vi.fn(),
            restoreProgressListArchive: vi.fn(),
            storageScope: "guest",
        });
        mockUseBatchContentItems.mockReturnValue({
            data: [],
            isError: false,
            isLoading: false,
            isSuccess: true,
            refetch: vi.fn(),
        });

        render(<CompletedPage />);

        expect(screen.getByText("Finish your first summary to see it appear here.")).toBeInTheDocument();
        expect(screen.queryByText(/book summary or podcast/i)).not.toBeInTheDocument();
    });
});
