"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
    X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";
import type { OnboardingSlide, OnboardingStatus } from "@/lib/onboarding";

interface AppOnboardingTourProps {
    isOpen: boolean;
    isSaving: boolean;
    onFinish: (status: OnboardingStatus) => void | Promise<void>;
    slides: OnboardingSlide[];
}

export function AppOnboardingTour({
    isOpen,
    isSaving,
    onFinish,
    slides,
}: AppOnboardingTourProps) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [mounted, setMounted] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const touchStartXRef = useRef<number | null>(null);

    const isLastSlide = activeIndex === slides.length - 1;
    const progressLabel = useMemo(
        () => `Slide ${activeIndex + 1} of ${slides.length}`,
        [activeIndex, slides.length]
    );

    const goToNextSlide = () => {
        setActiveIndex((current) => Math.min(current + 1, slides.length - 1));
    };

    const goToPreviousSlide = () => {
        setActiveIndex((current) => Math.max(current - 1, 0));
    };

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        setActiveIndex(0);
    }, [isOpen]);

    useOverlayInteractions({
        enabled: isOpen && mounted,
        containerRef,
        onEscape: () => {
            void onFinish("dismissed");
        },
        isolateBackground: true,
        scrollLock: true,
    });

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            const tab = document.activeElement?.closest('[role="tab"]');
            if (tab && containerRef.current?.contains(tab)) {
                const tabs = Array.from(containerRef.current.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
                const index = tabs.findIndex(button => button === tab);
                const next = event.key === "Home" ? 0
                    : event.key === "End" ? tabs.length - 1
                    : event.key === "ArrowRight" ? (index + 1) % tabs.length
                    : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length : null;
                if (next === null) return;
                event.preventDefault();
                setActiveIndex(next);
                tabs[next]?.focus();
                return;
            }
            if (event.key === "ArrowRight") {
                event.preventDefault();
                setActiveIndex((current) => Math.min(current + 1, slides.length - 1));
                return;
            }

            if (event.key === "ArrowLeft") {
                event.preventDefault();
                setActiveIndex((current) => Math.max(current - 1, 0));
                return;
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, slides.length]);

    if (!isOpen || !mounted) {
        return null;
    }

    return createPortal(
        <div className={`fixed inset-0 ${OVERLAY_LAYER_CLASS.dialog} overflow-x-hidden bg-[rgba(10,14,21,0.88)] backdrop-blur-xl`}>
            <div
                ref={containerRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="app-onboarding-title"
                className="app-onboarding flex h-[100dvh] min-h-[100dvh] flex-col overflow-hidden"
                data-testid="app-onboarding-tour"
            >
                <div className="flex flex-none items-center justify-between px-4 pb-3 safe-area-pt-md sm:px-8 sm:pt-6">
                    <div aria-live="polite" aria-atomic="true" className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-white/70">
                        {progressLabel}
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 rounded-full text-white/80 hover:bg-white/10 hover:text-white"
                        onClick={() => void onFinish("dismissed")}
                        disabled={isSaving}
                        aria-label="Skip tour"
                    >
                        Skip
                        <X className="ml-2 size-4" />
                    </Button>
                </div>

                <div
                    className="min-h-0 flex-1 overflow-hidden px-4 pb-4 sm:px-8 sm:pb-6"
                    data-testid="app-onboarding-body"
                >
                    <div
                        className="flex h-full min-w-0 w-full touch-pan-y transition-transform duration-300 ease-out"
                        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
                        data-testid="app-onboarding-track"
                        onTouchStart={(event) => {
                            touchStartXRef.current = event.changedTouches[0]?.clientX ?? null;
                        }}
                        onTouchEnd={(event) => {
                            const start = touchStartXRef.current;
                            const end = event.changedTouches[0]?.clientX ?? null;
                            touchStartXRef.current = null;

                            if (start === null || end === null) return;

                            const delta = end - start;
                            if (Math.abs(delta) < 48) return;

                            if (delta < 0) {
                                goToNextSlide();
                            } else {
                                goToPreviousSlide();
                            }
                        }}
                    >
                        {slides.map((slide, index) => {
                            const desktopImageSrc = slide.desktopImageSrc || slide.imageSrc;

                            return (
                                <section
                                    key={slide.title}
                                    className="app-focus-inset min-w-full overflow-y-auto overscroll-contain"
                                    tabIndex={index === activeIndex ? 0 : -1}
                                    id={`tour-slide-${index}`}
                                    role="tabpanel"
                                    aria-labelledby={`tour-tab-${index}`}
                                    inert={index !== activeIndex}
                                    aria-hidden={index !== activeIndex}
                                    data-testid={`app-onboarding-slide-${index + 1}`}
                                >
                                    <div className="h-full pr-1 sm:pr-0">
                                        <div className="mx-auto flex h-full w-full max-w-6xl flex-col justify-center-safe py-1 lg:py-3">
                                            <div
                                                className="flex h-full min-h-fit w-full flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-[linear-gradient(135deg,rgba(255,255,255,0.08),rgba(255,255,255,0.03))] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.28)] sm:gap-5 sm:rounded-[2rem] sm:p-6 lg:grid lg:h-auto lg:grid-cols-[0.96fr_1.04fr] lg:items-center lg:gap-7 lg:p-7"
                                                data-testid="app-onboarding-mobile-card"
                                            >
                                                <div className="flex min-w-0 flex-none flex-col justify-start gap-4 lg:gap-6">
                                                    <div className="min-h-[9.75rem] sm:min-h-[10.5rem] lg:min-h-0">
                                                        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/55">
                                                            {slide.eyebrow}
                                                        </p>
                                                        <h2
                                                            id={index === activeIndex ? "app-onboarding-title" : undefined}
                                                            className="mt-3 max-w-[16rem] font-serif text-[2.2rem] font-bold leading-[0.92] tracking-[-0.045em] text-white sm:max-w-[18rem] sm:text-[2.45rem] lg:mt-3 lg:max-w-[26rem] lg:text-[2.7rem]"
                                                        >
                                                            {slide.title}
                                                        </h2>
                                                        <p className="mt-3 max-w-[33rem] text-[0.96rem] leading-[1.75] text-white/72 sm:text-[1rem] sm:leading-[1.8] lg:mt-3 lg:max-w-[29rem] lg:text-[1rem] lg:leading-7">
                                                            {slide.body}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="relative min-w-0 flex-none overflow-hidden rounded-[1.4rem] border border-white/10 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.12),rgba(255,255,255,0.02))] p-3 sm:rounded-[1.6rem] sm:p-4 lg:self-center lg:rounded-[1.5rem] lg:p-3">
                                                    {slide.imageSrc ? (
                                                        <>
                                                            <div
                                                                className="relative h-[15.75rem] overflow-hidden rounded-[1.15rem] border border-white/10 bg-black/30 sm:h-[17rem] lg:hidden"
                                                                data-testid="app-onboarding-mobile-media-frame"
                                                            >
                                                                <Image
                                                                    src={slide.imageSrc}
                                                                    alt={slide.imageAlt}
                                                                    data-testid="app-onboarding-mobile-image"
                                                                    fill
                                                                    unoptimized
                                                                    sizes="(min-width: 1024px) 0px, 100vw"
                                                                    fetchPriority={index === 0 ? "high" : "auto"}
                                                                    loading={index === 0 ? "eager" : "lazy"}
                                                                    className="object-cover object-top"
                                                                />
                                                                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent" />
                                                            </div>

                                                            <div
                                                                className="relative hidden h-[300px] overflow-hidden rounded-[1.16rem] border border-white/10 bg-black/30 lg:block"
                                                                data-testid="app-onboarding-desktop-image-frame"
                                                            >
                                                                <Image
                                                                    src={desktopImageSrc}
                                                                    alt={slide.imageAlt}
                                                                    data-testid="app-onboarding-desktop-image"
                                                                    fill
                                                                    unoptimized
                                                                    sizes="(min-width: 1024px) 32rem, 0px"
                                                                    fetchPriority={index === 0 ? "high" : "auto"}
                                                                    loading={index === 0 ? "eager" : "lazy"}
                                                                    className="object-cover object-top"
                                                                />
                                                                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 to-transparent" />
                                                            </div>
                                                        </>
                                                    ) : null}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                </div>

                <div
                    className="flex-none border-t app-divider bg-black/25 px-4 py-4 safe-area-pb-md backdrop-blur-xl sm:px-8 sm:py-4 sm:pb-4"
                    data-testid="app-onboarding-footer"
                >
                    <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center" role="tablist" aria-label="Tour slides">
                            {slides.map((slide, index) => (
                                <button
                                    key={slide.title}
                                    type="button"
                                    id={`tour-tab-${index}`}
                                    role="tab"
                                    tabIndex={index === activeIndex ? 0 : -1}
                                    aria-controls={`tour-slide-${index}`}
                                    aria-selected={index === activeIndex}
                                    aria-label={`Go to slide ${index + 1}`}
                                    className="group app-focus-inset grid size-11 place-items-center rounded-full"
                                    onClick={() => setActiveIndex(index)}
                                >
                                    <span aria-hidden="true" className={cn(
                                        "h-2.5 rounded-full transition-all",
                                        index === activeIndex ? "w-8 bg-white" : "w-2.5 bg-white/55 group-hover:bg-white/75"
                                    )} />
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <Button
                                type="button"
                                variant="outline"
                                className="min-h-11 border-white/15 bg-transparent text-white hover:bg-white/8 hover:text-white"
                                onClick={goToPreviousSlide}
                                disabled={activeIndex === 0 || isSaving}
                            >
                                Back
                            </Button>

                            <Button
                                type="button"
                                className="min-h-11 min-w-32 rounded-full bg-white text-black hover:bg-white/90"
                                onClick={() => {
                                    if (isLastSlide) {
                                        void onFinish("completed");
                                        return;
                                    }

                                    goToNextSlide();
                                }}
                                disabled={isSaving}
                            >
                                {isSaving ? "Saving..." : isLastSlide ? "Start exploring" : "Next"}
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
