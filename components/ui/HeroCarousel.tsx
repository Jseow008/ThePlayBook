"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { FocusEvent } from "react";
import Link from "next/link";
import { Info, BookOpen, ChevronLeft, ChevronRight, Clock, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildReadPath } from "@/lib/content-paths";
import type { ContentItem } from "@/types/database";
import { APP_NAME } from "@/lib/brand";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

const IMAGE_TRANSITION_DURATION_MS = 1600;
const CONTENT_SWAP_DELAY_MS = 900;

interface HeroCarouselProps {
    items: ContentItem[];
}

export function HeroCarousel({ items }: HeroCarouselProps) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [contentIndex, setContentIndex] = useState(0);
    const [previousIndex, setPreviousIndex] = useState<number | null>(null);
    const [incomingVisible, setIncomingVisible] = useState(true);
    const [outgoingVisible, setOutgoingVisible] = useState(false);
    const [contentVisible, setContentVisible] = useState(true);
    const [rotationStopped, setRotationStopped] = useState(false);
    const [isFocusPaused, setIsFocusPaused] = useState(false);
    const [isHeroInView, setIsHeroInView] = useState(true);
    const [isDocumentVisible, setIsDocumentVisible] = useState(true);
    const heroShellRef = useRef<HTMLDivElement>(null);
    const autoRotateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const contentRevealTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const incomingFrameRef = useRef<number | null>(null);
    const contentRevealFrameRef = useRef<number | null>(null);
    const prefersReducedMotion = usePrefersReducedMotion();
    const isPaused = rotationStopped || isFocusPaused || prefersReducedMotion || !isHeroInView || !isDocumentVisible;

    const clearAutoRotate = useCallback(() => {
        if (!autoRotateTimeoutRef.current) return;
        clearTimeout(autoRotateTimeoutRef.current);
        autoRotateTimeoutRef.current = null;
    }, []);

    const clearTransition = useCallback(() => {
        if (!transitionTimeoutRef.current) return;
        clearTimeout(transitionTimeoutRef.current);
        transitionTimeoutRef.current = null;
    }, []);

    const clearContentReveal = useCallback(() => {
        if (!contentRevealTimeoutRef.current) return;
        clearTimeout(contentRevealTimeoutRef.current);
        contentRevealTimeoutRef.current = null;
    }, []);

    const clearContentRevealFrame = useCallback(() => {
        if (contentRevealFrameRef.current === null) return;
        cancelAnimationFrame(contentRevealFrameRef.current);
        contentRevealFrameRef.current = null;
    }, []);

    const clearIncomingFrame = useCallback(() => {
        if (incomingFrameRef.current === null) return;
        cancelAnimationFrame(incomingFrameRef.current);
        incomingFrameRef.current = null;
    }, []);

    const queueTransition = useCallback((getNextIndex: (prev: number) => number) => {
        clearAutoRotate();
        clearTransition();
        clearContentReveal();
        clearContentRevealFrame();
        clearIncomingFrame();

        const nextIndex = getNextIndex(activeIndex);
        setActiveIndex(nextIndex);

        if (nextIndex === activeIndex || prefersReducedMotion) {
            setPreviousIndex(null);
            setContentIndex(nextIndex);
            setIncomingVisible(true);
            setOutgoingVisible(false);
            setContentVisible(true);
            return;
        }

        setPreviousIndex(activeIndex);
        setIncomingVisible(false);
        setOutgoingVisible(true);
        setContentVisible(false);

        incomingFrameRef.current = requestAnimationFrame(() => {
            incomingFrameRef.current = null;
            setIncomingVisible(true);
            setOutgoingVisible(false);
        });

        contentRevealTimeoutRef.current = setTimeout(() => {
            setContentIndex(nextIndex);
            contentRevealFrameRef.current = requestAnimationFrame(() => {
                contentRevealFrameRef.current = null;
                setContentVisible(true);
            });
            contentRevealTimeoutRef.current = null;
        }, CONTENT_SWAP_DELAY_MS);

        transitionTimeoutRef.current = setTimeout(() => {
            setPreviousIndex(null);
            setIncomingVisible(true);
            setOutgoingVisible(false);
            transitionTimeoutRef.current = null;
        }, IMAGE_TRANSITION_DURATION_MS);
    }, [activeIndex, clearAutoRotate, clearContentReveal, clearContentRevealFrame, clearIncomingFrame, clearTransition, prefersReducedMotion]);

    const handleFocus = useCallback(() => {
        setIsFocusPaused(true);
        clearAutoRotate();
    }, [clearAutoRotate]);

    const handleBlur = useCallback((event: FocusEvent<HTMLDivElement>) => {
        const nextFocusedElement = event.relatedTarget instanceof Node ? event.relatedTarget : null;
        if (event.currentTarget.contains(nextFocusedElement)) return;
        setIsFocusPaused(false);
    }, []);

    useEffect(() => {
        const heroShell = heroShellRef.current;
        if (!heroShell || typeof IntersectionObserver === "undefined") return;

        const observer = new IntersectionObserver(([entry]) => {
            setIsHeroInView(entry.isIntersecting);
        }, { threshold: 0.1 });

        observer.observe(heroShell);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const updateDocumentVisibility = () => {
            setIsDocumentVisible(document.visibilityState === "visible");
        };

        updateDocumentVisibility();
        document.addEventListener("visibilitychange", updateDocumentVisibility);
        return () => document.removeEventListener("visibilitychange", updateDocumentVisibility);
    }, []);

    const renderImageLayer = useCallback((item: ContentItem, state: "active" | "previous") => {
        const isPrevious = state === "previous";
        const hasLandscapeHero = Boolean(item.hero_image_url);
        const imageSrc = item.hero_image_url || item.cover_image_url;

        return (
            <div
                key={item.id}
                className={cn(
                    "absolute inset-0 w-full h-full transition-opacity duration-[1600ms] ease-in-out",
                    isPrevious
                        ? outgoingVisible
                            ? "opacity-100"
                            : "opacity-0"
                        : incomingVisible
                            ? "opacity-100"
                            : "opacity-0"
                )}
            >
                {imageSrc ? (
                    <>
                        {hasLandscapeHero ? (
                            /* Wide editorial artwork remains the premium hero treatment when supplied. */
                            <div className="absolute top-0 right-0 bottom-0 w-full md:w-[85%] lg:w-[75%] xl:w-[65%]">
                                <ResilientImage
                                    src={imageSrc}
                                    alt={item.title}
                                    fill
                                    priority={activeIndex === 0 && !isPrevious}
                                    fetchPriority={activeIndex === 0 && !isPrevious ? "high" : "auto"}
                                    surface="hero-carousel"
                                    sizes="(max-width: 768px) 100vw, (max-width: 1280px) 85vw, 65vw"
                                    className="object-cover object-[50%_20%]"
                                    fallback={<div className="h-full w-full bg-card" />}
                                />
                                {!isPrevious && (
                                    <Link prefetch={false}
                                        href={`/preview/${item.id}`}
                                        aria-label={`Preview ${item.title}`}
                                        tabIndex={-1}
                                        className="absolute inset-x-0 top-0 bottom-12 z-10 cursor-pointer md:inset-0"
                                    />
                                )}
                            </div>
                        ) : (
                            /* Cover-only items use an enlarged focal crop, with a soft version behind it for edge fill. */
                            <>
                                <div className="absolute -inset-6 scale-105 opacity-45 blur-2xl">
                                    <ResilientImage
                                        src={imageSrc}
                                        alt=""
                                        fill
                                        surface="hero-carousel"
                                        sizes="128px"
                                        fetchPriority="low"
                                        className="object-cover"
                                        fallback={<div className="h-full w-full bg-card" />}
                                    />
                                </div>
                                <div className="browse-portrait absolute inset-y-0 right-0 overflow-hidden">
                                    <ResilientImage
                                        src={imageSrc}
                                        alt={item.title}
                                        fill
                                        priority={activeIndex === 0 && !isPrevious}
                                        fetchPriority={activeIndex === 0 && !isPrevious ? "high" : "auto"}
                                        surface="hero-carousel"
                                        sizes="(max-width: 767px) min(63vw, 260px), (max-width: 1023px) 65vw, 54vw"
                                        className="object-cover object-[50%_30%]"
                                        fallback={<div className="h-full w-full bg-card" />}
                                    />
                                    {!isPrevious && (
                                        <Link prefetch={false}
                                            href={`/preview/${item.id}`}
                                            aria-label={`Preview ${item.title}`}
                                            tabIndex={-1}
                                            className="absolute inset-x-0 top-0 bottom-12 z-10 cursor-pointer md:inset-0"
                                        />
                                    )}
                                </div>
                            </>
                        )}

                        {/* Full-screen Gradient Overlay to Blend Image into Background */}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/42 to-transparent via-[48%] to-[82%] md:bg-gradient-to-r md:from-background md:via-background md:to-transparent md:via-[15%] md:to-[60%] lg:via-[25%] lg:to-[70%] xl:via-[35%] xl:to-[80%]" />

                        {/* Top Vignette for Navbar Contrast */}
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-[26%] bg-gradient-to-b from-black/45 to-transparent md:h-[40%] md:from-black/60" />

                        {/* Supplementary horizontal text darkening for highly-lit images */}
                        <div className="hidden md:block absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent md:w-[60%] pointer-events-none" />
                        {/* Right-side vignette to soften the screen edge */}
                        <div className="pointer-events-none absolute inset-y-0 right-0 w-[10%] bg-gradient-to-l from-black/25 to-transparent md:w-[15%] md:from-black/40" />
                    </>
                ) : (
                    <div className="w-full h-full bg-card" />
                )}
            </div>
        );
    }, [activeIndex, incomingVisible, outgoingVisible]);

    useEffect(() => {
        if (activeIndex < items.length) return;

        setActiveIndex(0);
        setContentIndex(0);
        setPreviousIndex(null);
        setIncomingVisible(true);
        setOutgoingVisible(false);
        setContentVisible(true);
    }, [activeIndex, items.length]);

    useEffect(() => {
        if (contentIndex < items.length) return;
        setContentIndex(0);
    }, [contentIndex, items.length]);

    useEffect(() => {
        if (items.length <= 1 || isPaused) return;

        clearAutoRotate();
        autoRotateTimeoutRef.current = setTimeout(() => {
            queueTransition((prev) => (prev + 1) % items.length);
        }, 5000);

        return clearAutoRotate;
    }, [activeIndex, items.length, isPaused, clearAutoRotate, queueTransition]);

    useEffect(() => {
        return () => {
            clearAutoRotate();
            clearTransition();
            clearContentReveal();
            clearContentRevealFrame();
            clearIncomingFrame();
        };
    }, [clearAutoRotate, clearContentReveal, clearContentRevealFrame, clearIncomingFrame, clearTransition]);

    if (items.length === 0) {
        return (
            <div className="relative browse-hero-shell flex w-full items-center justify-center overflow-hidden bg-card">
                <div className="absolute inset-0 bg-black/50" />
                <div className="relative z-10 text-center px-4 max-w-3xl mx-auto">
                    <h1 className="mb-6 text-4xl font-black text-white md:text-7xl">
                        {APP_NAME}
                    </h1>
                    <p className="mx-auto max-w-2xl rounded-xl bg-black/40 p-4 text-lg text-muted-foreground backdrop-blur-sm md:text-xl">
                        Your next featured insight is being curated. Explore summaries across books, podcasts, articles, and videos below.
                    </p>
                </div>
                {/* Bottom Gradient to blend with content lanes */}
                <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent z-10" />
            </div>
        );
    }

    const safeActiveIndex = Math.min(activeIndex, items.length - 1);
    const safeContentIndex = Math.min(contentIndex, items.length - 1);
    const activeItem = items[safeActiveIndex];
    const contentItem = items[safeContentIndex];
    const previousItem = previousIndex === null ? null : items[previousIndex] ?? null;

    // Safely extract description from quick_mode_json
    const quickMode = contentItem.quick_mode_json as { hook?: string; big_idea?: string } | null;
    const description = quickMode?.hook || quickMode?.big_idea || `Experience this ${APP_NAME} content today.`;

    const readingTime = contentItem.duration_seconds && contentItem.duration_seconds > 0 ? (
        <>
            <Clock aria-hidden="true" className="size-3.5 md:size-4" />
            {Math.max(1, Math.round(contentItem.duration_seconds / 60))} min read
        </>
    ) : null;

    return (
        <div
            ref={heroShellRef}
            className="relative browse-hero-shell w-full overflow-clip bg-background"
            onFocusCapture={handleFocus}
            onBlurCapture={handleBlur}
        >
            {/* Background Image Layer */}
            <div className="absolute inset-0 w-full h-full">
                {previousItem && renderImageLayer(previousItem, "previous")}
                {renderImageLayer(activeItem, "active")}
                <div className="browse-hero-shade pointer-events-none absolute inset-0" />
            </div>

            {/* Content Layer */}
            <div className="pointer-events-none relative z-30 flex items-end md:items-center browse-hero-content-frame">
                <div
                    className="pointer-events-none browse-hero-content w-full px-4 pb-12 md:px-6 md:pb-0 lg:px-16"
                    data-testid="hero-carousel-content"
                >
                    <div className="browse-hero-copy grid min-w-0 gap-2 min-[360px]:gap-2.5 md:gap-4">
                        <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 md:min-h-8">
                            <div className="flex items-center text-xs font-semibold tracking-[0.16em] text-selection-ink md:text-sm">
                                <span>FEATURED</span>
                                {readingTime && (
                                    <span className="ml-3.5 hidden items-center gap-1.5 border-l border-white/30 pl-3.5 font-medium normal-case tracking-normal text-white/90 md:inline-flex">
                                        {readingTime}
                                    </span>
                                )}
                            </div>
                            {items.length > 1 && (
                                <div className="pointer-events-auto -my-2 -mr-3 flex items-center text-xs font-medium text-white tabular-nums md:-my-1.5 lg:mr-auto lg:ml-2">
                                    {!prefersReducedMotion && (
                                        <button
                                            type="button"
                                            className="focus-ring grid size-11 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                                            aria-label={rotationStopped ? "Resume featured rotation" : "Pause featured rotation"}
                                            onClick={() => {
                                                // Explicit resume works while the toggle retains focus.
                                                if (rotationStopped) setIsFocusPaused(false);
                                                setRotationStopped(!rotationStopped);
                                            }}
                                        >
                                            {rotationStopped ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="focus-ring grid size-11 place-items-center rounded-full hover:bg-white/10 lg:hidden"
                                        aria-label="Previous featured title"
                                        onClick={() => queueTransition(index => (index + items.length - 1) % items.length)}
                                    >
                                        <ChevronLeft className="size-5" aria-hidden="true" />
                                    </button>
                                    <span className="lg:hidden" aria-hidden="true">{safeActiveIndex + 1} / {items.length}</span>
                                    <button
                                        type="button"
                                        className="focus-ring grid size-11 place-items-center rounded-full hover:bg-white/10 lg:hidden"
                                        aria-label="Next featured title"
                                        onClick={() => queueTransition(index => (index + 1) % items.length)}
                                    >
                                        <ChevronRight className="size-5" aria-hidden="true" />
                                    </button>
                                    <span className="sr-only" aria-live={isPaused ? "polite" : "off"} aria-atomic="true">
                                        {safeContentIndex + 1} of {items.length}, {contentItem.title}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Title */}
                        <h1
                            className={cn(
                                "browse-hero-title max-w-5xl origin-left font-display font-bold text-white text-shadow-md transition-all duration-[1100ms]",
                                contentVisible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-4"
                            )}
                        >
                            {contentItem.title}
                        </h1>

                        {/* Content Metadata */}
                        <div
                            className={cn(
                                "browse-hero-meta flex flex-wrap items-center gap-2 transition-opacity duration-[1100ms] delay-100 lg:gap-3",
                                contentVisible ? "opacity-100" : "opacity-0"
                            )}
                        >
                            <span className="flex-shrink-0 rounded bg-white/5 ring-1 ring-white/20 ring-inset px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-white backdrop-blur-sm md:px-2 md:py-1 md:text-sm md:tracking-wide">
                                {contentItem.type}
                            </span>

                            {/* Group Author and Category for better wrapping */}
                            <span className="text-sm leading-snug text-white/80 md:text-base">
                                {contentItem.author && (
                                    <>
                                        by <span className="font-semibold text-white">{contentItem.author}</span>
                                    </>
                                )}
                                {contentItem.category && (
                                    <span className="ml-2 text-white/80">
                                        • {contentItem.category}
                                    </span>
                                )}
                            </span>
                        </div>

                        {/* Description */}
                        <p
                            className={cn(
                                "max-w-[31em] text-[0.95rem] leading-[1.42] text-pretty text-white/90 transition-all duration-[1100ms] delay-200 md:text-lg md:leading-[1.52] lg:text-xl",
                                contentVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
                            )}
                        >
                            {description}
                        </p>

                        {/* Action Buttons */}
                        <div
                            className={cn(
                                "browse-hero-actions flex flex-wrap items-center gap-2 pt-1 transition-all duration-[1100ms] delay-300 md:gap-2.5 md:pt-1.5 lg:gap-4",
                                contentVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
                            )}
                        >
                            <Link prefetch={false}
                                href={buildReadPath(contentItem)}
                                aria-label="Read Summary"
                                className="focus-ring pointer-events-auto flex min-h-11 items-center gap-2 rounded-full bg-white px-4.5 py-2 text-sm font-bold text-black transition-all hover:scale-105 hover:bg-white/95 active:scale-95 md:gap-2.5 md:px-6 md:py-2.5 md:text-base lg:px-6 lg:py-2.5"
                            >
                                <BookOpen className="h-4 w-4 fill-black md:h-5 md:w-5" />
                                <span className="md:hidden">Read</span>
                                <span className="hidden md:inline">Read Summary</span>
                            </Link>
                            <Link prefetch={false}
                                href={`/preview/${contentItem.id}`}
                                aria-label="Preview Takeaways"
                                className="focus-ring pointer-events-auto flex min-h-11 items-center gap-2 rounded-full border border-white/35 bg-white/10 px-4.5 py-2 text-sm font-semibold text-white backdrop-blur-md transition-all hover:scale-105 hover:border-white/40 hover:bg-black/40 active:scale-95 md:gap-2.5 md:px-6 md:py-2.5 md:text-base lg:px-6 lg:py-2.5"
                            >
                                <Info className="h-4 w-4 md:h-5 md:w-5" />
                                <span className="md:hidden">Preview</span>
                                <span className="hidden md:inline">Preview Takeaways</span>
                            </Link>
                            {readingTime && (
                                <span className="ml-0.5 inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-white min-[360px]:ml-2 min-[360px]:text-[13px] md:hidden">
                                    {readingTime}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {items.length > 1 && (
                <div className="absolute right-0 top-1/2 z-40 hidden -translate-y-1/2 flex-col pr-6 lg:flex">
                    {items.map((_, index) => (
                        <button
                            key={index}
                            type="button"
                            onClick={() => {
                                if (index === activeIndex) return;
                                queueTransition(() => index);
                            }}
                            className={cn(
                                "group flex h-11 w-16 cursor-pointer items-center justify-end rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                            )}
                            aria-label={`Go to item ${index + 1}`}
                            aria-current={index === activeIndex ? "true" : undefined}
                        >
                            <span
                                className={cn(
                                    "h-1 rounded-full shadow transition-all duration-500 ease-in-out",
                                    index === activeIndex
                                        ? "w-12 bg-selection-ink"
                                        : "w-6 bg-white/65 group-hover:w-9 group-hover:bg-white"
                                )}
                            />
                        </button>
                    ))}
                </div>
            )}

            {/* Bottom Gradient for seamless merge with content below */}
            <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent z-10" />
        </div>
    );
}
