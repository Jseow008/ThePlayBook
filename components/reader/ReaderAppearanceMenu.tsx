"use client";

import { useState, useRef, useEffect, useId, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, Sun, Moon, BookOpen, Maximize, Minimize, Rows4, Rows3, Rows2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReaderSettingsState, ReaderTheme } from "@/hooks/useReaderSettings";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";

const themeOptions: { value: ReaderTheme; label: string; icon: typeof Sun; preview: string }[] = [
    { value: "light", label: "Light", icon: Sun, preview: "bg-[hsl(0,0%,98%)] border-gray-300" },
    { value: "sepia", label: "Sepia", icon: BookOpen, preview: "bg-[hsl(36,33%,94%)] border-amber-300" },
    { value: "dark", label: "Dark", icon: Moon, preview: "bg-[hsl(240,10%,3.9%)] border-zinc-600" },
];

export type AppearanceSettings = Pick<ReaderSettingsState,
    "fontSize" | "fontFamily" | "readerTheme" | "lineHeight" |
    "setFontSize" | "setFontFamily" | "setReaderTheme" | "setLineHeight"
>;

export function ReaderAppearanceMenu({ surface, settings }: {
    surface: "reader" | "preview" | "demo";
    settings: AppearanceSettings;
}) {
    const isPreview = surface !== "reader";
    const [position, setPosition] = useState({ top: 16, left: 16 });
    const [isOpen, setIsOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const triggerButtonRef = useRef<HTMLButtonElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const { fontSize, fontFamily, readerTheme, lineHeight, setFontSize, setFontFamily, setReaderTheme, setLineHeight } = settings;
    const isCompactReaderControls = useMediaQuery(VIEWPORT_QUERIES.compactReaderControls);
    const [mounted, setMounted] = useState(false);
    const settingsId = useId();
    const themeLabelId = `${settingsId}-theme`;
    const fontLabelId = `${settingsId}-font`;
    const sizeLabelId = `${settingsId}-size`;
    const spacingLabelId = `${settingsId}-spacing`;
    const sheetTitleId = `${settingsId}-sheet-title`;

    useEffect(() => {
        setMounted(true);
    }, []);

    // Keep the larger Preview popover inside the viewport, even below a long hero.
    useLayoutEffect(() => {
        if (!isOpen || !mounted || !isPreview || isCompactReaderControls) return;
        const place = () => {
            const trigger = triggerButtonRef.current?.getBoundingClientRect();
            const panel = panelRef.current?.getBoundingClientRect();
            if (!trigger || !panel) return;
            setPosition({
                top: Math.max(16, Math.min(trigger.bottom + 8, window.innerHeight - panel.height - 16)),
                left: Math.max(16, Math.min(trigger.right - panel.width, window.innerWidth - panel.width - 16)),
            });
        };
        place();
        window.addEventListener("resize", place);
        window.addEventListener("scroll", place, true);
        return () => {
            window.removeEventListener("resize", place);
            window.removeEventListener("scroll", place, true);
        };
    }, [isOpen, mounted, isPreview, isCompactReaderControls]);

    // Track Fullscreen status
    useEffect(() => {
        if (isPreview) return;
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
    }, [isPreview]);

    useOverlayInteractions({
        enabled: isOpen && mounted,
        containerRef: panelRef,
        initialFocusRef: closeButtonRef,
        restoreFocusRef: triggerButtonRef,
        preventInitialFocusScroll: true,
        onEscape: () => setIsOpen(false),
        scrollLock: isCompactReaderControls,
    });

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch((err) => console.error(err));
        } else if (document.exitFullscreen) {
            document.exitFullscreen();
        }
        setIsOpen(false); // Close menu after toggling
    };

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent | TouchEvent) => {
            const target = event.target as Node;
            const insideTrigger = menuRef.current?.contains(target);
            const insidePortal = panelRef.current?.contains(target);
            if (!insideTrigger && !insidePortal) {
                setIsOpen(false);
            }
        };

        if (isOpen) {
            document.addEventListener("mousedown", handleClickOutside);
            document.addEventListener("touchstart", handleClickOutside);
        }

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("touchstart", handleClickOutside);
        };
    }, [isOpen]);

    const handleDecreaseSize = () => {
        if (fontSize === "large") setFontSize("medium");
        else if (fontSize === "medium") setFontSize("small");
    };

    const handleIncreaseSize = () => {
        if (fontSize === "small") setFontSize("medium");
        else if (fontSize === "medium") setFontSize("large");
    };

    const menuContent = (
        <div className={cn("space-y-4", surface !== "demo" && readerTheme === "dark" && "app-appearance")}>
            {/* Theme Selection */}
            <div className="space-y-2">
                <span id={themeLabelId} className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Theme
                </span>
                <div role="group" aria-labelledby={themeLabelId} className="grid grid-cols-3 gap-2">
                    {themeOptions.map((option) => (
                        <button
                            key={option.value}
                            onClick={() => setReaderTheme(option.value)}
                            aria-pressed={readerTheme === option.value}
                            className={cn(
                                "flex flex-col items-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium border transition-all",
                                readerTheme === option.value
                                    ? "border-primary ring-1 ring-primary text-primary"
                                    : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                            )}
                        >
                            <div className={cn("w-8 h-5 rounded border", option.preview)} />
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Font Family Selection */}
            <div className="space-y-2">
                <span id={fontLabelId} className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Font
                </span>
                <div role="group" aria-labelledby={fontLabelId} className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => setFontFamily("sans")}
                        aria-pressed={fontFamily === "sans"}
                        className={cn(
                                "min-h-11 px-3 py-2 rounded-lg text-sm font-medium border transition-all sm:min-h-0",
                            fontFamily === "sans"
                                ? "bg-primary/10 border-primary text-primary"
                                : "bg-secondary/50 border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                    >
                        <span className="font-sans">Sans</span>
                    </button>
                    <button
                        onClick={() => setFontFamily("serif")}
                        aria-pressed={fontFamily === "serif"}
                        className={cn(
                                "min-h-11 px-3 py-2 rounded-lg text-sm font-medium border transition-all sm:min-h-0",
                            fontFamily === "serif"
                                ? "bg-primary/10 border-primary text-primary"
                                : "bg-secondary/50 border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                    >
                        <span className="font-serif">Serif</span>
                    </button>
                </div>
            </div>

            {/* Font Size Selection */}
            <div className="space-y-2">
                <span id={sizeLabelId} className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Size
                </span>
                <div role="group" aria-labelledby={sizeLabelId} className="flex items-center justify-between bg-secondary/50 rounded-lg border border-border/50 p-1">
                    <button
                        onClick={handleDecreaseSize}
                        disabled={fontSize === "small"}
                        className="min-h-11 min-w-11 rounded-md p-2.5 text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:min-w-0"
                        aria-label="Decrease font size"
                    >
                        <Minus className="size-4" />
                    </button>
                    <span className="text-sm font-medium text-foreground w-16 text-center capitalize">
                        {fontSize}
                    </span>
                    <button
                        onClick={handleIncreaseSize}
                        disabled={fontSize === "large"}
                        className="min-h-11 min-w-11 rounded-md p-2.5 text-muted-foreground transition-all hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:min-w-0"
                        aria-label="Increase font size"
                    >
                        <Plus className="size-4" />
                    </button>
                </div>
            </div>

            {/* Line Height Selection */}
            <div className="space-y-2">
                <span id={spacingLabelId} className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Spacing
                </span>
                <div role="group" aria-labelledby={spacingLabelId} className="grid grid-cols-3 gap-2">
                    <button
                        onClick={() => setLineHeight("compact")}
                        aria-label="Compact line spacing"
                        aria-pressed={lineHeight === "compact"}
                        className={cn(
                            "flex min-h-11 items-center justify-center rounded-lg border px-2 py-2 font-medium transition-all sm:min-h-0",
                            lineHeight === "compact"
                                ? "bg-primary/10 border-primary text-primary text-secondary-foreground"
                                : "bg-secondary/50 border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                        title="Compact Spacing"
                    >
                        <Rows4 className="size-4" />
                    </button>
                    <button
                        onClick={() => setLineHeight("default")}
                        aria-label="Default line spacing"
                        aria-pressed={lineHeight === "default"}
                        className={cn(
                            "flex min-h-11 items-center justify-center rounded-lg border px-2 py-2 font-medium transition-all sm:min-h-0",
                            lineHeight === "default"
                                ? "bg-primary/10 border-primary text-primary"
                                : "bg-secondary/50 border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                        title="Default Spacing"
                    >
                        <Rows3 className="size-4" />
                    </button>
                    <button
                        onClick={() => setLineHeight("relaxed")}
                        aria-label="Relaxed line spacing"
                        aria-pressed={lineHeight === "relaxed"}
                        className={cn(
                            "flex min-h-11 items-center justify-center rounded-lg border px-2 py-2 font-medium transition-all sm:min-h-0",
                            lineHeight === "relaxed"
                                ? "bg-primary/10 border-primary text-primary"
                                : "bg-secondary/50 border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                        title="Relaxed Spacing"
                    >
                        <Rows2 className="size-4" />
                    </button>
                </div>
            </div>

            {/* Fullscreen Toggle */}
            {!isPreview && <div className="hidden sm:block pt-2 mt-2 border-t border-border/50">
                <button
                    onClick={toggleFullscreen}
                    className="w-full flex items-center justify-between p-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                >
                    <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
                    {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
                </button>
            </div>}
            {isPreview && (
                <p id={`${settingsId}-description`} className="border-t border-border/50 pt-3 text-xs leading-relaxed text-muted-foreground">
                    {surface === "demo" ? "Applies only to this demo." : "Applies to Preview and the reader."}
                </p>
            )}
        </div>
    );

    const previewHeader = (
        <div className="mb-4 flex items-center justify-between">
            <h2 id={sheetTitleId} className="text-sm font-semibold">Appearance</h2>
            <button ref={closeButtonRef} type="button" onClick={() => setIsOpen(false)} aria-label="Close Appearance" className="focus-ring inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground">
                <X className="size-4" aria-hidden="true" />
            </button>
        </div>
    );

    return (
        <div className="relative" ref={menuRef}>
            {/* Trigger Button */}
            <button
                ref={triggerButtonRef}
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "reader-header-control inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary p-0 text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground sm:h-10 sm:w-10",
                    isOpen && "bg-secondary/80 text-foreground ring-2 ring-ring"
                )}
                aria-label="Appearance"
                aria-controls={`${settingsId}-panel`}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
            >
                <span className="font-serif italic font-bold text-[1.1rem] leading-none mb-0.5 mt-0.5">Aa</span>
            </button>

            {/* Menu Render via Portal or inline */}
            {isOpen && mounted && (
                isCompactReaderControls ? createPortal(
                    <>
                        <div
                            className={cn(
                                "reader-settings-motion-backdrop fixed inset-0 bg-background/80 backdrop-blur-sm animate-in fade-in motion-reduce:animate-none",
                                OVERLAY_LAYER_CLASS.popover
                            )}
                            onClick={() => setIsOpen(false)}
                        />
                        <div
                            ref={panelRef}
                            id={`${settingsId}-panel`}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby={sheetTitleId}
                            aria-describedby={isPreview ? `${settingsId}-description` : undefined}
                            tabIndex={-1}
                            className={cn(
                                `reader-${readerTheme} font-sans`,
                                "max-h-[90dvh] overflow-y-auto reader-settings-motion-sheet fixed inset-x-0 bottom-0 w-full rounded-t-2xl border-t border-border bg-card p-4 shadow-[0_-8px_30px_rgb(0,0,0,0.12)] animate-in slide-in-from-bottom-full duration-300 motion-reduce:animate-none motion-reduce:transition-none",
                                OVERLAY_LAYER_CLASS.sheetRaised
                            )}
                        >
                            <div className="-mt-1 mb-4 flex items-center justify-between border-b border-border/50 pb-3">
                                <h2 id={sheetTitleId} className="text-base font-semibold text-foreground">
                                    Appearance
                                </h2>
                                <button
                                    ref={closeButtonRef}
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="focus-ring -mr-2 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                                    aria-label="Close Appearance"
                                >
                                    <X className="size-5" aria-hidden="true" />
                                </button>
                            </div>
                            {menuContent}
                        </div>
                    </>,
                    document.body
                ) : isPreview ? createPortal(
                    <div
                        ref={panelRef}
                        id={`${settingsId}-panel`}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={sheetTitleId}
                        aria-describedby={`${settingsId}-description`}
                        style={position}
                        className={cn(`reader-${readerTheme} font-sans`, "fixed max-h-[calc(100dvh-2rem)] w-64 overflow-y-auto rounded-xl border border-border bg-card p-4 text-foreground shadow-2xl", OVERLAY_LAYER_CLASS.drawer)}
                    >
                        {previewHeader}
                        {menuContent}
                    </div>,
                    document.body
                ) : (
                    <div
                        ref={panelRef}
                        id={`${settingsId}-panel`}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Appearance"
                        tabIndex={-1}
                        className={cn(
                            "absolute right-0 mt-2 w-64 bg-card border border-border rounded-xl shadow-2xl p-4 animate-fade-in origin-top-right",
                            OVERLAY_LAYER_CLASS.drawer
                        )}
                    >
                        {menuContent}
                    </div>
                )
            )}
        </div>
    );
}
