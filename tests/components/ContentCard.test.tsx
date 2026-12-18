import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContentCard } from "@/components/ui/ContentCard";
import { LandingContentCard } from "@/components/ui/landing/LandingContentCard";
import {
    CONTENT_CARD_ASPECT_CLASS,
    CONTENT_CARD_IMAGE_SIZES,
} from "@/components/ui/content-card-standards";
import type { ContentItem } from "@/types/database";
import type { ReadingProgressData } from "@/hooks/useReadingProgress";

const mockToggleMyList = vi.fn();
const mockIsInMyList = vi.fn(() => false);
const mockGetProgress = vi.fn<(_: string) => ReadingProgressData | null>();
const mockToastSuccess = vi.fn();

vi.mock("next/link", () => ({
    default: ({ children, href, prefetch, ...props }: { children: React.ReactNode; href: string; prefetch?: boolean | null }) => (
        <a href={href} data-prefetch={String(prefetch)} {...props}>
            {children}
        </a>
    ),
}));

vi.mock("next/image", () => ({
    default: ({
        alt,
        fill,
        priority,
        unoptimized,
        ...props
    }: React.ImgHTMLAttributes<HTMLImageElement> & {
        fill?: boolean;
        priority?: boolean;
        unoptimized?: boolean;
    }) => {
        void fill;
        void priority;
        void unoptimized;
        return <img alt={alt} {...props} />;
    },
}));

vi.mock("@/lib/image-fallback", () => ({ reportImageFallback: vi.fn() }));

vi.mock("sonner", () => ({
    toast: {
        success: (...args: unknown[]) => mockToastSuccess(...args),
    },
}));

vi.mock("@/hooks/useReadingProgress", () => ({
    useReadingProgress: () => ({
        isInMyList: mockIsInMyList,
        toggleMyList: mockToggleMyList,
        getProgress: mockGetProgress,
    }),
}));

describe("ContentCard", () => {
    const item: ContentItem = {
        id: "11111111-1111-1111-1111-111111111111",
        title: "Deep Work",
        type: "book",
        status: "verified",
        quick_mode_json: null,
        duration_seconds: 1800,
        author: "Cal Newport",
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
        mockToggleMyList.mockReset().mockResolvedValue(true);
        mockIsInMyList.mockReset();
        mockGetProgress.mockReset();
        mockToastSuccess.mockReset();
        mockIsInMyList.mockReturnValue(false);
        mockGetProgress.mockReturnValue(null);
    });

    it("links a passage result to its section with an encoded excerpt", () => {
        render(<ContentCard item={item} navigationMode="read" passage={{ id: "section-id", match: "A & B" }} />);
        const link = screen.getByRole("link", { name: "Read Deep Work" });
        expect(link).toHaveAttribute("href", `/read/${item.id}/deep-work?passage=section-id&match=A+%26+B`);
    });

    it.each([true, false])("opens the reader without prior progress (user state %s)", (enableUserState) => {
        render(<ContentCard item={item} navigationMode="read" enableUserState={enableUserState} />);
        expect(screen.getByRole("link", { name: "Read Deep Work" })).toHaveAttribute("href", `/read/${item.id}/deep-work`);
    });

    it.each(["mouse", "keyboard"])("prefetches card links only after %s intent", (intent) => {
        render(<ContentCard item={item} enableUserState={false} showDesktopQuickActions />);
        const links = screen.getAllByRole("link");
        for (const link of links) expect(link).toHaveAttribute("data-prefetch", "false");
        if (intent === "mouse") fireEvent.mouseEnter(links[0]);
        else fireEvent.focus(links[0]);
        for (const link of links) expect(link).toHaveAttribute("data-prefetch", "null");
        expect(links[0]).toHaveAttribute("href", `/preview/${item.id}`);
    });

    it.each([false, true])("hydrates streamed cards after saved state loads (completed=%s)", async (isCompleted) => {
        const container = document.createElement("div");
        container.innerHTML = renderToString(<ContentCard item={item} navigationMode="resume" />);
        document.body.appendChild(container);
        // The shared provider can load the device copy before this streamed card hydrates.
        mockIsInMyList.mockReturnValue(true);
        mockGetProgress.mockReturnValue({
            itemId: item.id, completed: ["0"], totalSegments: 3, lastSegmentIndex: 0,
            isCompleted, lastReadAt: "2026-11-13T01:00:00Z",
        });
        const recoverable: unknown[] = [];
        let root: ReturnType<typeof hydrateRoot> | undefined;
        try {
            await act(async () => {
                root = hydrateRoot(container, <ContentCard item={item} navigationMode="resume" />, {
                    onRecoverableError: error => recoverable.push(error),
                });
            });
            expect(recoverable).toEqual([]);
            expect(screen.getByRole("button", { name: "Remove Deep Work from Saved" })).toBeVisible();
            expect(screen.queryByRole("img", { name: "Deep Work completed" }) !== null).toBe(isCompleted);
        } finally {
            await act(async () => root?.unmount());
            container.remove();
        }
    });

    it("defaults to the preview page", () => {
        render(<ContentCard item={item} />);

        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
    });

    it("uses item-specific bookmark labels", () => {
        render(<ContentCard item={item} />);

        expect(screen.getByRole("button", { name: "Save Deep Work to Library" }))
            .toHaveClass("touch-target-44");
    });

    it("shows NEW for an older draft that was published within the last seven days", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-08-30T12:00:00Z"));

        try {
            render(
                <ContentCard
                    item={{
                        ...item,
                        created_at: "2026-01-01T00:00:00Z",
                        published_at: "2026-08-27T12:00:00Z",
                    }}
                    enableUserState={false}
                />
            );

            expect(screen.getByText("NEW")).toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    it("does not show NEW for an item published more than seven days ago, even if it was updated recently", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-08-30T12:00:00Z"));

        try {
            render(
                <ContentCard
                    item={{
                        ...item,
                        created_at: "2026-01-01T00:00:00Z",
                        published_at: "2026-08-22T12:00:00Z",
                        updated_at: "2026-08-29T12:00:00Z",
                    }}
                    enableUserState={false}
                />
            );

            expect(screen.queryByText("NEW")).not.toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    it("falls back to the creation date when publication time is unavailable", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-08-30T12:00:00Z"));

        try {
            render(
                <ContentCard
                    item={{
                        ...item,
                        created_at: "2026-08-27T12:00:00Z",
                        published_at: null,
                    }}
                    enableUserState={false}
                />
            );

            expect(screen.getByText("NEW")).toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    it("prioritizes the completed state over NEW", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-08-30T12:00:00Z"));

        try {
            render(
                <ContentCard
                    item={{
                        ...item,
                        published_at: "2026-08-27T12:00:00Z",
                    }}
                    enableUserState={false}
                    showCompletedBadge
                />
            );

            expect(screen.queryByText("NEW")).not.toBeInTheDocument();
            expect(screen.getByRole("img", { name: "Deep Work completed" })).toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    it("uses the shared catalog card frame and image sizing contract", () => {
        render(
            <ContentCard
                item={{
                    ...item,
                    cover_image_url: "https://example.com/deep-work.jpg",
                }}
            />
        );

        const link = screen.getByRole("link", { name: "Preview Deep Work" });
        expect(link.parentElement).toHaveClass(CONTENT_CARD_ASPECT_CLASS);
        expect(link.parentElement).toHaveClass(
            "max-md:active:scale-[0.98]",
            "motion-reduce:active:scale-100",
        );
        expect(link.parentElement?.querySelector(".content-card-motion-overlay")).toHaveClass(
            "max-md:group-active:opacity-25",
        );
        expect(link.parentElement?.querySelector(".content-card-motion-border")).toHaveClass(
            "max-md:group-active:border-white/40",
        );
        expect(screen.getByAltText("Deep Work")).toHaveAttribute("sizes", CONTENT_CARD_IMAGE_SIZES);
    });

    it("keeps the cover visible before hydration and clears its placeholder after loading", () => {
        render(
            <ContentCard
                item={{
                    ...item,
                    cover_image_url: "https://example.com/deep-work.jpg",
                }}
            />
        );

        const placeholder = screen.getByTestId("content-card-image-loading");
        const image = screen.getByAltText("Deep Work");

        expect(placeholder).toHaveClass("opacity-100", "motion-safe:animate-pulse");
        expect(image).toHaveClass("opacity-100", "transition-transform");

        fireEvent.load(image);

        expect(placeholder).toHaveClass("opacity-0");
        expect(image).toHaveClass("opacity-100");
    });

    it("keeps the landing preview link and metadata available throughout cover loading", () => {
        render(<LandingContentCard item={{ ...item, cover_image_url: "/pending.jpg" }} />);
        const image = screen.getByAltText("Deep Work");
        const skeleton = screen.getByTestId("content-card-image-loading");
        expect(skeleton).toHaveAttribute("data-cover-loaded", "false");
        expect(image.closest("[data-fade-cover]")).not.toBeNull();
        const link = screen.getByRole("link", { name: "Preview Deep Work" });
        expect(link).toHaveAttribute("href", "/preview/" + item.id);
        expect(screen.getByRole("heading", { name: "Deep Work" })).toBeVisible();
        expect(screen.getByText("Productivity")).toBeVisible();
        expect(screen.getByText("30 min")).toBeVisible();
        fireEvent.load(image);
        expect(skeleton).toHaveAttribute("data-cover-loaded", "true");
        expect(link).toBeInTheDocument();
    });

    it("skips the landing fade for a cached image", () => {
        const complete = vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
        try {
            render(<LandingContentCard item={{ ...item, cover_image_url: "/cached.jpg" }} />);
            expect(screen.getByAltText("Deep Work").closest("[data-fade-cover]")).toBeNull();
        } finally {
            complete.mockRestore();
        }
    });

    it("replaces a failed landing image with the static type icon while preserving the link", () => {
        render(<LandingContentCard item={{ ...item, cover_image_url: "/missing.jpg" }} />);
        fireEvent.error(screen.getByAltText("Deep Work"));
        const layer = screen.getByTestId("content-card-image-loading").parentElement;
        expect(layer?.querySelector("img")).toBeNull();
        expect(layer?.querySelector("svg")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute("href", "/preview/" + item.id);
    });

    it("keeps card actions discoverable without large-screen hover-only opacity classes", () => {
        const onRemove = vi.fn();
        const onSecondaryRemove = vi.fn();

        render(
            <ContentCard
                item={item}
                onRemove={onRemove}
                onSecondaryRemove={onSecondaryRemove}
                removeLabel="Archive from List"
                secondaryRemoveLabel="Delete from List"
            />
        );

        const bookmarkButton = screen.getByRole("button", { name: "Save Deep Work to Library" });
        const removeButton = screen.getByRole("button", { name: "Archive from List" });
        const secondaryRemoveButton = screen.getByRole("button", { name: "Delete from List" });

        for (const action of [bookmarkButton, removeButton, secondaryRemoveButton]) {
            expect(action).toHaveClass("content-card-hover-action");
            expect(action).toHaveClass("touch-target-44");
            expect(action.className).not.toContain("lg:opacity-0");
            expect(action.className).not.toContain("lg:group-hover:opacity-100");
        }
    });

    it("groups optional history actions behind one menu trigger when requested", () => {
        const onRemove = vi.fn();
        const onSecondaryRemove = vi.fn();

        render(
            <ContentCard
                item={item}
                onRemove={onRemove}
                onSecondaryRemove={onSecondaryRemove}
                removeLabel="Hide from Completed"
                secondaryRemoveLabel="Remove from reading history"
                showRemoveMenu
            />
        );

        expect(screen.queryByRole("button", { name: "Hide from Completed" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Remove from reading history" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Manage Deep Work" }));

        fireEvent.click(screen.getByRole("menuitem", { name: "Hide from Completed" }));
        expect(onRemove).toHaveBeenCalledWith(item.id);
    });

    it("dismisses the history action menu on an outside click or Escape", () => {
        render(
            <ContentCard
                item={item}
                onRemove={vi.fn()}
                removeLabel="Hide from Completed"
                showRemoveMenu
            />
        );

        const trigger = screen.getByRole("button", { name: "Manage Deep Work" });
        fireEvent.click(trigger);
        expect(screen.getByRole("menu", { name: "Manage Deep Work" })).toBeInTheDocument();

        fireEvent.pointerDown(document.body);
        expect(screen.queryByRole("menu", { name: "Manage Deep Work" })).not.toBeInTheDocument();

        fireEvent.click(trigger);
        expect(screen.getByRole("menuitem")).toHaveFocus();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(trigger).toHaveFocus();
        expect(screen.queryByRole("menu", { name: "Manage Deep Work" })).not.toBeInTheDocument();
    });

    it("does not render an inert bookmark button when user state is disabled", () => {
        render(<ContentCard item={item} enableUserState={false} />);

        expect(screen.queryByRole("button", { name: "Save Deep Work to Library" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toBeInTheDocument();
    });

    it("opens the reader when resume mode has usable progress", () => {
        mockGetProgress.mockReturnValue({
            itemId: item.id,
            completed: ["segment-1"],
            lastSegmentIndex: 0,
            maxSegmentIndex: 0,
            lastReadAt: "2026-03-10T00:00:00Z",
            isCompleted: false,
            totalSegments: 5,
        });

        render(<ContentCard item={item} navigationMode="resume" />);

        expect(screen.getByRole("link", { name: "Read Deep Work" })).toHaveAttribute(
            "href",
            "/read/11111111-1111-1111-1111-111111111111/deep-work"
        );
    });

    it("falls back to the preview page in resume mode when progress is missing", () => {
        render(<ContentCard item={item} navigationMode="resume" />);

        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
    });

    it("keeps the remove action working on the card with a configurable label", () => {
        const onRemove = vi.fn();

        render(
            <ContentCard
                item={item}
                onRemove={onRemove}
                navigationMode="resume"
                removeLabel="Archive from List"
            />
        );

        fireEvent.click(screen.getByRole("button", { name: "Archive from List" }));

        expect(onRemove).toHaveBeenCalledWith(item.id);
    });

    it("uses the compact title typography only when requested", () => {
        const { rerender } = render(<ContentCard item={item} titleDensity="app-compact" />);

        expect(screen.getByRole("heading", { name: "Deep Work" }).className).toContain("text-[0.92rem]");
        expect(screen.getByRole("heading", { name: "Deep Work" }).className).toContain("leading-[1.16]");

        rerender(<ContentCard item={item} />);

        expect(screen.getByRole("heading", { name: "Deep Work" }).className).toContain("text-[0.95rem]");
        expect(screen.getByRole("heading", { name: "Deep Work" }).className).toContain("leading-[1.18]");
    });

    it("keeps the expanded title accessible once and leaves other card layouts unchanged", () => {
        const { rerender } = render(<ContentCard item={item} />);

        expect(screen.getAllByRole("heading", { name: item.title })).toHaveLength(1);
        expect(screen.getByRole("heading", { name: item.title })).toHaveClass("content-card-expanded-title");
        expect(screen.getByRole("link", { name: `Preview ${item.title}` })).toHaveAttribute(
            "href", `/preview/${item.id}`,
        );

        rerender(<ContentCard item={item} showMoreTitleLines={false} />);

        expect(screen.getAllByRole("heading", { name: item.title })).toHaveLength(1);
        expect(screen.getByRole("heading", { name: item.title })).toHaveClass("line-clamp-3");
    });

    it("fits mobile credits, restores desktop text and disconnects pending resize work", () => {
        let resize = () => {};
        const disconnect = vi.fn();
        const observe = vi.fn();
        vi.stubGlobal("ResizeObserver", class {
            constructor(callback: () => void) { resize = callback; }
            observe = observe;
            unobserve() {}
            disconnect = disconnect;
        });
        const media = window.matchMedia("(min-width: 768px)");
        Object.defineProperty(media, "matches", { configurable: true, writable: true, value: false });
        const matchMedia = vi.spyOn(window, "matchMedia").mockReturnValue(media);
        try {
            const { unmount } = render(<ContentCard item={item} onReflectionClick={() => {}} />);
            const credits = screen.getAllByText(item.author!);
            const author = credits.find(element => element.getAttribute("aria-hidden") !== "true")!;
            const title = screen.getByRole("heading", { name: item.title });
            const card = author.closest(".content-card-title-container")!;
            let titleTop = 100;
            Object.defineProperty(card, "offsetWidth", { configurable: true, value: 128 });
            Object.defineProperty(author, "offsetParent", { configurable: true, value: card });
            Object.defineProperty(title, "offsetParent", { configurable: true, value: card });
            Object.defineProperty(author, "offsetTop", { configurable: true, value: 56 });
            Object.defineProperty(title, "offsetTop", { configurable: true, get: () => titleTop });
            author.style.lineHeight = "13.5px";

            act(() => resize());
            expect(author.style.getPropertyValue("--content-card-author-lines")).toBe("2");
            titleTop = 78;
            act(() => resize());
            expect(author.style.getPropertyValue("--content-card-author-lines")).toBe("1");
            expect(credits.filter(element => element.getAttribute("aria-hidden") !== "true")).toHaveLength(1);
            expect(author).toHaveTextContent(item.author!);
            expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute("href", `/preview/${item.id}`);
            expect(observe).toHaveBeenCalledTimes(4);

            Object.defineProperty(media, "matches", { value: true });
            act(() => resize());
            expect(author.style.getPropertyValue("--content-card-author-lines")).toBe("");
            Object.defineProperty(media, "matches", { value: false });
            titleTop = 100;
            act(() => resize());
            expect(author.style.getPropertyValue("--content-card-author-lines")).toBe("2");
            unmount();
            expect(disconnect).toHaveBeenCalledOnce();
            resize();
            expect(author.style.getPropertyValue("--content-card-author-lines")).toBe("");
        } finally {
            matchMedia.mockRestore();
            vi.unstubAllGlobals();
        }
    });

    it("renders a desktop hover hook without changing the primary link", () => {
        render(
            <ContentCard
                item={{
                    ...item,
                    quick_mode_json: {
                        hook: "Train attention by protecting your best hours from shallow work.",
                        big_idea: "Deep work compounds.",
                        key_takeaways: ["Protect focus"],
                    },
                }}
            />
        );

        expect(screen.getAllByText("Train attention by protecting your best hours from shallow work.").length).toBeGreaterThan(0);
        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
    });

    it("renders opt-in desktop read and preview actions without changing the card destination", () => {
        render(<ContentCard item={item} showDesktopQuickActions showMoreTitleLines />);

        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
        expect(screen.getByRole("link", { name: "Read summary: Deep Work" })).toHaveAttribute(
            "href",
            "/read/11111111-1111-1111-1111-111111111111/deep-work"
        );
        expect(screen.getByRole("link", { name: "Preview takeaways for Deep Work" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
    });

    it("shows a full completion bar from user progress across card surfaces", () => {
        mockGetProgress.mockReturnValue({
            itemId: item.id,
            completed: ["segment-1", "segment-2"],
            lastSegmentIndex: 1,
            maxSegmentIndex: 1,
            lastReadAt: "2026-03-10T00:00:00Z",
            isCompleted: true,
            totalSegments: 2,
        });

        render(<ContentCard item={item} />);

        const completionBar = screen.getByRole("img", { name: "Deep Work completed" });
        expect(completionBar).toHaveClass("bottom-px", "h-1.5", "bg-black/50", "backdrop-blur-md");
        expect(completionBar.querySelector(".content-card-motion-progress")).toHaveClass("bg-primary/70");
        expect(completionBar.querySelector(".content-card-motion-progress")).toHaveStyle({ width: "100%" });
        expect(screen.getByRole("button", { name: "Save Deep Work to Library" }).parentElement).toHaveClass("right-2");
    });

    it("places the reflection control to the right of the bookmark and exposes its saved state", () => {
        const onReflectionClick = vi.fn();

        render(
            <ContentCard
                item={item}
                reflectionState="saved"
                onReflectionClick={onReflectionClick}
            />
        );

        const reflectionButton = screen.getByRole("button", { name: "Edit reflection for Deep Work" });
        const bookmarkButton = screen.getByRole("button", { name: "Save Deep Work to Library" });

        expect(reflectionButton.parentElement).toBe(bookmarkButton.parentElement);
        expect(reflectionButton).toHaveClass("text-primary");
        expect(reflectionButton.parentElement).toHaveClass("right-2", "gap-2");
        const visibleCredit = screen.getAllByText("Cal Newport").find(element => element.getAttribute("aria-hidden") !== "true");
        expect(visibleCredit?.closest(".pointer-events-none")).toHaveClass("pt-14");

        fireEvent.click(reflectionButton);
        expect(onReflectionClick).toHaveBeenCalledOnce();
    });

    it("falls back to the non-image artwork treatment after a direct external source fails", () => {
        const itemWithCover = {
            ...item,
            cover_image_url: "https://example.com/deep-work.jpg",
        };

        render(<ContentCard item={itemWithCover} />);

        fireEvent.error(screen.getByAltText("Deep Work"));

        expect(screen.queryByAltText("Deep Work")).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Preview Deep Work" })).toBeInTheDocument();
    });
});
