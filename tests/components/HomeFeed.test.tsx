import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomeFeed } from "@/components/ui/HomeFeed";
import type { ContentItem, HomepageSection } from "@/types/database";

vi.mock("@/components/ui/HeroCarousel", () => ({
    HeroCarousel: () => <div data-testid="hero-carousel" />,
}));

vi.mock("@/components/ui/BrowseReadingPanel", () => ({
    BrowseReadingPanel: () => <div data-testid="browse-reading-panel" />,
}));

vi.mock("@/components/ui/RecommendationsRow", () => ({
    RecommendationsRow: ({ showUserCompletionBadge, showMoreTitleLines }: { showUserCompletionBadge?: boolean; showMoreTitleLines?: boolean }) => (
        <div
            data-testid="recommendations-row"
            data-more-title-lines={String(showMoreTitleLines)}
            data-user-completion-badge={String(showUserCompletionBadge)}
        />
    ),
}));

vi.mock("@/components/ui/Logo", () => ({
    Logo: () => <span>Netflux</span>,
}));

vi.mock("@/components/ui/ContentLane", () => ({
    ContentLane: ({
        title,
        enableCardUserState,
        viewAllHref,
        showCardDesktopQuickActions,
        showCardUserCompletionBadge,
        showMoreCardTitleLines,
    }: {
        title: React.ReactNode;
        enableCardUserState?: boolean;
        viewAllHref?: string;
        showCardDesktopQuickActions?: boolean;
        showCardUserCompletionBadge?: boolean;
        showMoreCardTitleLines?: boolean;
    }) => (
        <div
            data-testid="content-lane"
            data-enable-card-user-state={String(enableCardUserState)}
            data-view-all-href={viewAllHref ?? ""}
            data-desktop-quick-actions={String(showCardDesktopQuickActions)}
            data-more-title-lines={String(showMoreCardTitleLines)}
            data-user-completion-badge={String(showCardUserCompletionBadge)}
        >
            {title}
        </div>
    ),
}));

describe("HomeFeed", () => {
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

    const section: HomepageSection = {
        id: "section-1",
        title: "Featured Section",
        filter_type: "category",
        filter_value: "Productivity",
        order_index: 1,
        is_active: true,
        created_at: "2026-03-01T00:00:00Z",
        updated_at: "2026-03-01T00:00:00Z",
    };

    const buildItems = (count: number) => Array.from({ length: count }, (_, index) => ({
        ...item,
        id: `${String(index + 1).padStart(8, "0")}-1111-1111-1111-111111111111`,
        title: `Item ${index + 1}`,
    }));

    it("leaves browse feed cards interactive so bookmark buttons can save to Library", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[section]}
                sectionItems={{ [section.id]: [item] }}
            />
        );

        const [newOnNetfluxLane] = screen.getAllByTestId("content-lane");

        expect(newOnNetfluxLane).toHaveTextContent("New on Netflux");
        expect(screen.getByText("Featured Section")).toBeInTheDocument();

        for (const lane of screen.getAllByTestId("content-lane")) {
            expect(lane).toHaveAttribute("data-enable-card-user-state", "undefined");
            expect(lane).toHaveAttribute("data-desktop-quick-actions", "true");
            expect(lane).toHaveAttribute("data-more-title-lines", "true");
            expect(lane).toHaveAttribute("data-user-completion-badge", "true");
        }
        expect(screen.getByTestId("recommendations-row")).toHaveAttribute("data-more-title-lines", "true");
        expect(screen.getByTestId("recommendations-row")).toHaveAttribute(
            "data-user-completion-badge",
            "true",
        );
        const hero = screen.getByTestId("hero-carousel");
        const panel = screen.getByTestId("browse-reading-panel");
        expect(hero.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(panel.compareDocumentPosition(newOnNetfluxLane) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("does not show Explore All when the newest shelf contains every matching item", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[]}
                sectionItems={{}}
            />
        );

        const [newOnNetfluxLane] = screen.getAllByTestId("content-lane");

        expect(newOnNetfluxLane).toHaveTextContent("New on Netflux");
        expect(newOnNetfluxLane).toHaveAttribute("data-view-all-href", "");
    });

    it("links the newest shelf to the full catalog when an additional item exists", () => {
        render(
            <HomeFeed
                items={buildItems(11)}
                featuredItems={[item]}
                sections={[]}
                sectionItems={{}}
            />
        );

        const [newOnNetfluxLane] = screen.getAllByTestId("content-lane");

        expect(newOnNetfluxLane).toHaveAttribute("data-view-all-href", "/browse/shelf/new");
    });

    it("links category shelves to their exact catalog when an additional item exists", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[section]}
                sectionItems={{ [section.id]: buildItems(11) }}
            />
        );

        const categoryLane = screen.getAllByTestId("content-lane")[1];

        expect(categoryLane).toHaveAttribute(
            "data-view-all-href",
            "/browse/shelf/section-1",
        );
    });

    it.each([
        ["author", "Steven Bartlett", "/browse/shelf/section-1"],
        ["title", "Diary of a CEO", "/browse/shelf/section-1"],
    ])("links %s shelves to their configured section", (filterType, filterValue, expectedHref) => {
        const keywordSection = {
            ...section,
            filter_type: filterType,
            filter_value: filterValue,
        };

        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[keywordSection]}
                sectionItems={{ [keywordSection.id]: buildItems(11) }}
            />
        );

        const keywordLane = screen.getAllByTestId("content-lane")[1];

        expect(keywordLane).toHaveAttribute("data-view-all-href", expectedHref);
    });

    it("links featured shelves to their configured section", () => {
        const featuredSection = {
            ...section,
            filter_type: "featured",
            filter_value: "true",
        };

        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[featuredSection]}
                sectionItems={{ [featuredSection.id]: buildItems(11) }}
            />
        );

        const featuredLane = screen.getAllByTestId("content-lane")[1];

        expect(featuredLane).toHaveAttribute("data-view-all-href", "/browse/shelf/section-1");
    });

    it("offers desktop-only catalog search after the final lane and before the footer", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[]}
                sectionItems={{}}
            />
        );

        const recoveryTitle = screen.getByRole("heading", {
            name: "Haven't found the right summary?",
        });
        const recoverySection = recoveryTitle.closest("section");
        const recommendations = screen.getByTestId("recommendations-row");
        const footer = screen.getByRole("contentinfo");

        expect(recoverySection).not.toBeNull();
        expect(recoverySection).toHaveClass("hidden", "md:block");
        expect(recoverySection).toHaveTextContent("Search the full catalog for a topic, title, or author.");
        const searchLink = screen.getByRole("link", { name: "Search all summaries" });

        expect(searchLink).toHaveAttribute("href", "/search");
        expect(searchLink).toHaveClass("min-h-11", "border");
        expect(recoverySection!.querySelector('a[href="/ask"]')).toBeNull();
        expect(recommendations.compareDocumentPosition(recoverySection!) & Node.DOCUMENT_POSITION_FOLLOWING)
            .toBeTruthy();
        expect(recoverySection!.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING)
            .toBeTruthy();
    });

    it("expands footer link touch targets without changing their labels", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[]}
                sectionItems={{}}
            />
        );

        for (const label of ["Browse", "About", "Contact", "Privacy", "Terms"]) {
            expect(screen.getByRole("link", { name: label })).toHaveClass("touch-target-44");
        }
    });

    it("keeps the Browse footer logo within the app experience", () => {
        render(
            <HomeFeed
                items={[item]}
                featuredItems={[item]}
                sections={[]}
                sectionItems={{}}
            />
        );

        expect(screen.getByRole("link", { name: "Netflux" })).toHaveAttribute("href", "/browse");
    });
});
