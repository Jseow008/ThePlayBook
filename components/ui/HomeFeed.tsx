"use client";

import Link from "next/link";

import { HeroCarousel } from "@/components/ui/HeroCarousel";

import { RecommendationsRow } from "@/components/ui/RecommendationsRow";
import { ContentLane } from "@/components/ui/ContentLane";
import { BrowseReadingPanel } from "@/components/ui/BrowseReadingPanel";
import { Logo } from "@/components/ui/Logo";
import type { ContentItem, HomepageSection } from "@/types/database";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/brand";
import {
    BROWSE_LANE_ITEM_LIMIT,
    getBrowseSectionViewAllHref,
    hasMoreBrowseItems,
} from "@/lib/browse-lanes";

interface HomeFeedProps {
    items: ContentItem[];
    featuredItems: ContentItem[];
    sections: HomepageSection[];
    sectionItems: Record<string, ContentItem[]>;

}

export function HomeFeed({
    items,
    featuredItems,
    sections,
    sectionItems,

}: HomeFeedProps) {
    return (
        <div className="browse-feed flex min-h-screen flex-col bg-background">
            <div className="flex-1">
                {/* Hero Carousel */}
                <HeroCarousel items={featuredItems} />

                <div className={cn(
                    "relative z-10 space-y-3 pb-3 transition-all duration-500 md:space-y-8 md:pb-0",
                    featuredItems.length > 0 ? "-mt-5 md:-mt-8 pt-0" : "pt-16 md:pt-24"
                )}>
                    <BrowseReadingPanel />
                    {/* Standard Feed View */}
                    <div className="discovery-cards space-y-8 md:space-y-10 lg:space-y-14 animate-in fade-in duration-500">
                        {/* New / Latest Additions */}
                        <ContentLane
                            title={
                                <div className="flex items-center gap-2">
                                    <span>New on </span>
                                    <span className="font-brand text-[0.95em] font-bold uppercase tracking-[0.18em]">
                                        {APP_NAME}
                                    </span>
                                </div>
                            }
                            items={items.slice(0, BROWSE_LANE_ITEM_LIMIT)}
                            viewAllHref={hasMoreBrowseItems(items) ? "/browse/shelf/new" : undefined}
                            cardTitleDensity="app-compact"
                            showMoreCardTitleLines
                            reduceCardDesktopGradient
                            showCardDesktopQuickActions
                            showCardUserCompletionBadge
                        />

                        {/* Dynamic Sections from Admin */}
                        {(sections || []).map((section) => {
                            const sectionContent = sectionItems[section.id] || [];
                            if (sectionContent.length === 0) return null;

                            return (
                                <ContentLane
                                    key={section.id}
                                    title={section.title}
                                    items={sectionContent.slice(0, BROWSE_LANE_ITEM_LIMIT)}
                                    viewAllHref={hasMoreBrowseItems(sectionContent)
                                        ? getBrowseSectionViewAllHref(section)
                                        : undefined}
                                    cardTitleDensity="app-compact"
                                    showMoreCardTitleLines
                                    reduceCardDesktopGradient
                                    showCardDesktopQuickActions
                                    showCardUserCompletionBadge
                                />
                            );
                        })}

                        {/* Personalized Recommendations */}
                        <RecommendationsRow
                            cardTitleDensity="app-compact"
                            showMoreTitleLines
                            reduceDesktopGradient
                            showDesktopQuickActions
                            showUserCompletionBadge
                        />
                    </div>

                    <section
                        aria-labelledby="browse-recovery-title"
                        className="hidden px-6 pt-2 md:block lg:px-16"
                    >
                        <div className="flex items-center justify-between gap-8 border-t app-divider py-6 lg:py-8">
                            <div>
                                <h2
                                    id="browse-recovery-title"
                                    className="font-display text-lg font-semibold tracking-tight text-foreground"
                                >
                                    Haven&apos;t found the right summary?
                                </h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Search the full catalog for a topic, title, or author.
                                </p>
                            </div>

                            <Link prefetch={false}
                                href="/search"
                                className="focus-ring touch-target-44 inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/5 px-5 text-sm font-semibold text-foreground transition-colors hover:bg-white/15"
                            >
                                Search all summaries
                            </Link>
                        </div>
                    </section>
                </div>
            </div>

            {/* Footer */}
            <footer className="mt-3 border-t app-divider bg-card/10 px-4 py-6 backdrop-blur-sm md:mt-0 md:px-6 md:py-8 lg:px-16">
                <div className="flex flex-col md:flex-row items-center justify-between gap-6 text-sm text-muted-foreground">
                    <div className="flex flex-col items-center gap-3 md:items-start">
                        <Link prefetch={false} href="/browse" className="focus-ring touch-target-44 inline-flex rounded-sm">
                            <Logo height={26} />
                        </Link>
                        <div className="max-w-[275px] space-y-1 text-center text-balance md:max-w-none md:text-left">
                            <p>Turn what you read into a personal knowledge library.</p>
                            <p>© 2026 {APP_NAME}. All rights reserved.</p>
                        </div>
                    </div>
                    <nav aria-label="Footer navigation" className="flex max-w-[260px] flex-wrap items-center justify-center gap-x-7 text-foreground/80 lg:max-w-none">
                        <Link prefetch={false} href="/browse" className="focus-ring touch-target-44 inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground">Browse</Link>
                        <Link prefetch={false} href="/about" className="focus-ring touch-target-44 inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground">About</Link>
                        <Link prefetch={false} href="mailto:javierseowww@gmail.com" className="focus-ring touch-target-44 inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground">Contact</Link>
                        <Link prefetch={false} href="/privacy" className="focus-ring touch-target-44 inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground">Privacy</Link>
                        <Link prefetch={false} href="/terms" className="focus-ring touch-target-44 inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground">Terms</Link>
                    </nav>
                </div>
            </footer>
        </div>
    );
}
