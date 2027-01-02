import { render, screen, fireEvent, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroCarousel } from "@/components/ui/HeroCarousel";
import type { ContentItem } from "@/types/database";

vi.mock("next/link", () => ({
    default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
        <a href={href} {...props}>{children}</a>
    ),
}));

vi.mock("next/image", () => ({
    default: ({ alt, fill, priority, unoptimized, ...props }: any) => {
        void fill;
        void priority;
        void unoptimized;
        return <img alt={alt || ""} {...props} />;
    },
}));

function mockMatchMedia(prefersReducedMotion = false) {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
            matches: query === "(prefers-reduced-motion: reduce)" ? prefersReducedMotion : false,
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    });
}

describe("HeroCarousel", () => {
    const items: ContentItem[] = [
        {
            id: "11111111-1111-1111-1111-111111111111",
            title: "First Feature",
            type: "article",
            status: "verified",
            quick_mode_json: null,
            duration_seconds: 600,
            author: "Author One",
            cover_image_url: "https://example.com/one.jpg",
            hero_image_url: "https://example.com/one-hero.jpg",
            category: "Category",
            is_featured: true,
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
        },
        {
            id: "22222222-2222-2222-2222-222222222222",
            title: "Second Feature",
            type: "book",
            status: "verified",
            quick_mode_json: null,
            duration_seconds: 900,
            author: "Author Two",
            cover_image_url: "https://example.com/two.jpg",
            hero_image_url: "https://example.com/two-hero.jpg",
            category: "Category",
            is_featured: true,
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
            created_at: "2026-03-02T00:00:00Z",
            published_at: "2026-03-02T00:00:00Z",
            content_updated_at: null,
            updated_at: "2026-03-02T00:00:00Z",
            deleted_at: null,
        isbn: null,
        update_source_id: null,
        reading_revision: null,
        },
        {
            id: "33333333-3333-3333-3333-333333333333",
            title: "Third Feature",
            type: "podcast",
            status: "verified",
            quick_mode_json: null,
            duration_seconds: 1200,
            author: "Author Three",
            cover_image_url: "https://example.com/three.jpg",
            hero_image_url: "https://example.com/three-hero.jpg",
            category: "Category",
            is_featured: true,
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
            created_at: "2026-03-03T00:00:00Z",
            published_at: "2026-03-03T00:00:00Z",
            content_updated_at: null,
            updated_at: "2026-03-03T00:00:00Z",
            deleted_at: null,
        isbn: null,
        update_source_id: null,
        reading_revision: null,
        },
    ];

    beforeEach(() => {
        vi.useFakeTimers();
        mockMatchMedia(false);
    });

    afterEach(() => {
        act(() => {
            vi.runOnlyPendingTimers();
        });
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it("wraps in either direction and updates the destination without motion", () => {
        mockMatchMedia(true);
        render(<HeroCarousel items={items} />);
        expect(screen.queryByRole("button", { name: "Pause featured rotation" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Previous featured title" }));
        expect(screen.getByRole("heading", { name: "Third Feature" })).toBeVisible();
        expect(screen.getByRole("link", { name: "Preview Takeaways" })).toHaveAttribute("href", `/preview/${items[2].id}`);
        fireEvent.click(screen.getByRole("button", { name: "Next featured title" }));
        expect(screen.getByRole("heading", { name: "First Feature" })).toBeVisible();
        expect(screen.getByText("1 / 3")).toBeVisible();
    });

    it("keeps rotation stopped until explicitly resumed", () => {
        render(<HeroCarousel items={items} />);
        const toggle = screen.getByRole("button", { name: "Pause featured rotation" });
        fireEvent.focusIn(toggle);
        fireEvent.click(toggle);
        act(() => vi.advanceTimersByTime(7000));
        expect(screen.getByRole("heading", { name: "First Feature" })).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Resume featured rotation" }));
        act(() => vi.advanceTimersByTime(6000));
        expect(screen.getByRole("heading", { name: "Second Feature" })).toBeVisible();
    });

    it("omits navigation when only one feature exists", () => {
        render(<HeroCarousel items={[items[0]]} />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("keeps a manual selection if clicked right before autoplay triggers", () => {
        render(<HeroCarousel items={items} />);

        expect(screen.getByRole("heading", { name: "First Feature" })).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(4900);
        });

        act(() => {
            fireEvent.click(screen.getByRole("button", { name: "Go to item 3" }));
        });

        act(() => {
            vi.advanceTimersByTime(1000);
        });

        expect(screen.getByRole("heading", { name: "Third Feature" })).toBeInTheDocument();
    });

    it("continues autoplay while the pointer is hovering over the hero", () => {
        render(<HeroCarousel items={items} />);

        fireEvent.mouseEnter(screen.getByTestId("hero-carousel-content"));

        act(() => {
            vi.advanceTimersByTime(5900);
        });

        expect(screen.getByRole("heading", { name: "Second Feature" })).toBeInTheDocument();
    });

    it("pauses autoplay when the hero is outside the viewport", () => {
        let onIntersection: IntersectionObserverCallback | null = null;

        class MockIntersectionObserver {
            constructor(callback: IntersectionObserverCallback) {
                onIntersection = callback;
            }

            observe = vi.fn();
            disconnect = vi.fn();
            unobserve = vi.fn();
            takeRecords = vi.fn(() => []);
            root = null;
            rootMargin = "0px";
            thresholds = [0.1];
        }

        vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
        render(<HeroCarousel items={items} />);

        act(() => {
            onIntersection?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver);
        });

        act(() => {
            vi.advanceTimersByTime(7000);
        });

        expect(screen.getByRole("heading", { name: "First Feature" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Go to item 1" })).toHaveAttribute("aria-current", "true");
    });

    it("pauses autoplay while keyboard focus is inside the hero", () => {
        render(<HeroCarousel items={items} />);

        const readLink = screen.getByRole("link", { name: "Read Summary" });

        act(() => {
            fireEvent.focusIn(readLink);
        });

        act(() => {
            vi.advanceTimersByTime(7000);
        });

        expect(screen.getByRole("heading", { name: "First Feature" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Go to item 1" })).toHaveAttribute("aria-current", "true");
    });

    it("does not autoplay when reduced motion is requested", () => {
        mockMatchMedia(true);

        render(<HeroCarousel items={items} />);

        act(() => {
            vi.advanceTimersByTime(7000);
        });

        expect(screen.getByRole("heading", { name: "First Feature" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Go to item 1" })).toHaveAttribute("aria-current", "true");
    });

    it("exposes focused and current states on manual indicators", () => {
        render(<HeroCarousel items={items} />);

        const firstIndicator = screen.getByRole("button", { name: "Go to item 1" });
        const secondIndicator = screen.getByRole("button", { name: "Go to item 2" });

        expect(firstIndicator).toHaveAttribute("aria-current", "true");
        expect(firstIndicator).toHaveClass("focus-visible:ring-2", "focus-visible:ring-white");
        expect(secondIndicator).not.toHaveAttribute("aria-current");
    });

    it("lets pointer users open the current preview from the active artwork", () => {
        render(<HeroCarousel items={items} />);

        const artworkPreviewLink = screen.getByRole("link", { name: "Preview First Feature" });

        expect(artworkPreviewLink).toHaveAttribute("href", "/preview/11111111-1111-1111-1111-111111111111");
        expect(artworkPreviewLink).toHaveAttribute("tabindex", "-1");
    });

    it("keeps a cover-only featured item intact in the portrait fallback", () => {
        const coverOnlyItem = { ...items[0], hero_image_url: null };

        render(<HeroCarousel items={[coverOnlyItem]} />);

        expect(screen.getByAltText("First Feature")).toHaveAttribute("src", "https://example.com/one.jpg");
        expect(screen.getByRole("link", { name: "Preview First Feature" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
        expect(screen.getByAltText("").parentElement).toHaveClass("blur-2xl");
        expect(screen.getByAltText("")).toHaveAttribute("sizes", "128px");
    });

    it("keeps the hero content visible if the direct artwork fails", () => {
        render(<HeroCarousel items={items} />);

        fireEvent.error(screen.getByAltText("First Feature"));

        expect(screen.queryByAltText("First Feature")).not.toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "First Feature" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Read Summary" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Preview Takeaways" })).toHaveAttribute(
            "href",
            "/preview/11111111-1111-1111-1111-111111111111"
        );
    });

    it("uses the displayed title’s reading time and omits unknown durations", () => {
        const { rerender } = render(<HeroCarousel items={[items[0]]} />);
        const times = screen.getAllByText("10 min read");
        expect(times).toHaveLength(2);
        expect(times[0]).toHaveClass("hidden", "md:inline-flex");
        expect(times[1]).toHaveClass("md:hidden");
        rerender(<HeroCarousel items={[{ ...items[0], duration_seconds: 0 }]} />);
        expect(screen.queryByText(/min read/)).not.toBeInTheDocument();
    });

    it("shows the mobile description without hiding it on smaller screens", () => {
        render(<HeroCarousel items={items} />);

        const description = screen.getByText("Experience this Netflux content today.");

        expect(description).toBeInTheDocument();
        expect(description).toHaveClass("text-[0.95rem]", "md:text-lg", "lg:text-xl");
        expect(description).not.toHaveClass("hidden");
    });

    it("lifts the mobile hero content stack while preserving desktop alignment classes", () => {
        render(<HeroCarousel items={items} />);

        expect(screen.getByTestId("hero-carousel-content")).toHaveClass("pb-12", "md:pb-0");
    });

    it("falls back to the default description when no hook or big idea exists", () => {
        render(<HeroCarousel items={items} />);

        expect(screen.getByText("Experience this Netflux content today.")).toBeInTheDocument();
    });
});
