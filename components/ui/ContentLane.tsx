"use client";

import { useId, useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ContentItem } from "@/types/database";
import { ContentCard } from "@/components/ui/ContentCard";
import { COMPACT_SHELF_CARD_CLASS, COMPACT_SHELF_IMAGE_SIZES } from "@/components/ui/content-card-standards";

interface ContentLaneProps {
    title: React.ReactNode;
    items: ContentItem[];
    viewAllHref?: string;
    cardNavigationMode?: "preview" | "resume";
    cardTitleDensity?: "default" | "app-compact";
    showMoreCardTitleLines?: boolean;
    reduceCardDesktopGradient?: boolean;
    enableCardUserState?: boolean;
    showCardDesktopQuickActions?: boolean;
    showCardUserCompletionBadge?: boolean;
}

const LANE_CARD_SELECTOR = "[data-content-lane-card]";

export function ContentLane({
    title,
    items,
    viewAllHref,
    cardNavigationMode = "preview",
    cardTitleDensity = "default",
    showMoreCardTitleLines = true,
    reduceCardDesktopGradient = false,
    enableCardUserState = true,
    showCardDesktopQuickActions = false,
    showCardUserCompletionBadge = false,
}: ContentLaneProps) {
    const titleId = useId();
    const scrollRef = useRef<HTMLDivElement>(null);
    const [showLeftArrow, setShowLeftArrow] = useState(false);
    const [showRightArrow, setShowRightArrow] = useState(false);

    const scroll = (direction: "left" | "right") => {
        const container = scrollRef.current;
        if (!container) return;

        const cards = Array.from(container.querySelectorAll<HTMLElement>(LANE_CARD_SELECTOR));
        if (cards.length === 0) return;

        const containerStyle = window.getComputedStyle(container);
        const containerPaddingLeft = parseFloat(containerStyle.paddingLeft) || 0;
        const maxScrollLeft = container.scrollWidth - container.clientWidth;
        const getCardScrollLeft = (card: HTMLElement) => card.offsetLeft - containerPaddingLeft;
        const currentIndex = cards.reduce((closestIndex, card, index) => {
            const closestDistance = Math.abs(getCardScrollLeft(cards[closestIndex]) - container.scrollLeft);
            const cardDistance = Math.abs(getCardScrollLeft(card) - container.scrollLeft);
            return cardDistance < closestDistance ? index : closestIndex;
        }, 0);
        const cardStride = cards[1]
            ? cards[1].offsetLeft - cards[0].offsetLeft
            : cards[0].offsetWidth;
        const visibleCardCount = Math.max(1, Math.floor((container.clientWidth - containerPaddingLeft) / cardStride));
        const scrollStep = Math.max(1, visibleCardCount - 1);
        const targetIndex = Math.max(
            0,
            Math.min(
                cards.length - 1,
                direction === "left" ? currentIndex - scrollStep : currentIndex + scrollStep,
            ),
        );
        const targetScrollLeft = Math.max(0, Math.min(getCardScrollLeft(cards[targetIndex]), maxScrollLeft));

        container.scrollTo({
            left: targetScrollLeft,
            behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
    };

    const updateArrowState = useCallback(() => {
        const container = scrollRef.current;
        if (!container) return;

        const { scrollLeft, scrollWidth, clientWidth } = container;
        const maxScroll = scrollWidth - clientWidth;
        // Keep both controls mounted at the ends, allowing for fractional scrolling.
        setShowLeftArrow(maxScroll > 1 && scrollLeft > 1);
        setShowRightArrow(scrollLeft < maxScroll - 1);
    }, []);

    useEffect(() => {
        const container = scrollRef.current;
        if (!container) return;
        // Arrow controls use md:flex. Native mobile swiping needs no arrow
        // geometry, per-card observers, or scroll-driven React updates.
        const desktop = window.matchMedia("(min-width: 768px)");
        let stopMeasurements: (() => void) | undefined;

        const syncMeasurements = () => {
            if (!desktop.matches) {
                stopMeasurements?.();
                stopMeasurements = undefined;
                setShowLeftArrow(false);
                setShowRightArrow(false);
                return;
            }
            if (stopMeasurements) return;

            const resizeObserver = typeof ResizeObserver === "undefined"
                ? null
                : new ResizeObserver(updateArrowState);
            updateArrowState();
            container.addEventListener("scroll", updateArrowState, { passive: true });
            window.addEventListener("resize", updateArrowState);
            resizeObserver?.observe(container);
            container.querySelectorAll<HTMLElement>(LANE_CARD_SELECTOR).forEach((card) => {
                resizeObserver?.observe(card);
            });
            stopMeasurements = () => {
                resizeObserver?.disconnect();
                container.removeEventListener("scroll", updateArrowState);
                window.removeEventListener("resize", updateArrowState);
            };
        };

        syncMeasurements();
        desktop.addEventListener("change", syncMeasurements);
        return () => {
            desktop.removeEventListener("change", syncMeasurements);
            stopMeasurements?.();
        };
    }, [items.length, updateArrowState]);

    if (items.length === 0) return null;

    return (
        <section aria-labelledby={titleId} className="animate-in fade-in py-0.5 duration-500 md:py-2">
            <div className="mb-1.5 flex items-center justify-between gap-3 px-4 md:mb-2 md:px-6 lg:pl-16 lg:pr-25">
                <h2 id={titleId} className="min-w-0 font-display text-lg font-semibold tracking-tight wrap-anywhere text-foreground md:text-2xl">
                    {title}
                </h2>
                <div className="flex shrink-0 items-center">
                    {viewAllHref && (
                        <Link
                            href={viewAllHref}
                            className="focus-ring touch-target-44 -my-2 inline-flex min-h-11 items-center gap-1 rounded-sm text-[13px] font-medium text-foreground/85 transition-colors hover:text-foreground md:-my-1.5 md:text-sm"
                        >
                            See all <ChevronRight className="size-4 md:hidden" aria-hidden="true" />
                        </Link>
                    )}
                    {(showLeftArrow || showRightArrow) && (
                        <div className="hidden items-center md:-my-1.5 md:flex">
                            {viewAllHref && <span className="mx-3 h-4 w-px bg-white/20" aria-hidden="true" />}
                            {(["left", "right"] as const).map(direction => {
                                const Arrow = direction === "left" ? ChevronLeft : ChevronRight;
                                const available = direction === "left" ? showLeftArrow : showRightArrow;
                                return (
                                    <button
                                        key={direction}
                                        type="button"
                                        onClick={() => scroll(direction)}
                                        aria-label={`Scroll ${direction}`}
                                        disabled={!available}
                                        className="focus-ring group grid size-11 place-items-center rounded-full disabled:opacity-40"
                                    >
                                        <span className="grid size-8.5 place-items-center rounded-full border border-white/25 bg-white/5 transition-colors group-enabled:group-hover:bg-white/15">
                                            <Arrow className="size-4.5" aria-hidden="true" />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <div className="relative">
                {/* Scroll Container Wrapper - Clipped to hide scrollbar */}
                <div className="relative w-full overflow-hidden">
                    <div
                        ref={scrollRef}
                        data-testid="content-lane-scroller"
                        className="scrollbar-hide snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-3 pt-3 scroll-smooth motion-reduce:scroll-auto md:scroll-px-6 md:px-6 md:pb-4 md:pt-4 lg:scroll-px-16 lg:px-16"
                    >
                        <div className="flex w-max gap-3 md:gap-4">
                            {items.map((item) => (
                                <div
                                    key={item.id}
                                    data-content-lane-card
                                    className={COMPACT_SHELF_CARD_CLASS}
                                >
                                    <ContentCard
                                        item={item}
                                        imageSizes={COMPACT_SHELF_IMAGE_SIZES}
                                        enableUserState={enableCardUserState}
                                        navigationMode={cardNavigationMode}
                                        titleDensity={cardTitleDensity}
                                        showMoreTitleLines={showMoreCardTitleLines}
                                        reduceDesktopGradient={reduceCardDesktopGradient}
                                        showDesktopQuickActions={showCardDesktopQuickActions}
                                        showUserCompletionBadge={showCardUserCompletionBadge}
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Fade edges */}
                <div
                    className={cn(
                        "absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-background to-transparent pointer-events-none transition-opacity duration-200 md:w-24",
                        showLeftArrow ? "opacity-100" : "opacity-0"
                    )}
                />
                <div
                    className={cn(
                        "absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-background to-transparent pointer-events-none transition-opacity duration-200 md:w-24",
                        showRightArrow ? "opacity-100" : "opacity-0"
                    )}
                />
            </div>
        </section>
    );
}
