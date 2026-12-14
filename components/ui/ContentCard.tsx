"use client";

import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
    BookOpen,
    Headphones,
    FileText,
    Info,
    Trash2,
    Video,
    Archive,
    Ellipsis,
    Lightbulb,
    Play,
} from "lucide-react";
import type { ContentItem } from "@/types/database";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { cn } from "@/lib/utils";
import { buildReadPath } from "@/lib/content-paths";
import { toast } from "sonner";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { LibrarySaveButton } from "@/components/ui/LibrarySaveButton";
import {
    CONTENT_CARD_ASPECT_CLASS,
    CONTENT_CARD_IMAGE_SIZES,
} from "@/components/ui/content-card-standards";

interface ContentCardProps {
    item: ContentItem;
    onPreview?: (link: HTMLAnchorElement) => void;
    showCompletedBadge?: boolean;
    showUserCompletionBadge?: boolean;
    onRemove?: (id: string) => void;
    removeLabel?: string;
    removeIcon?: "archive" | "trash";
    onSecondaryRemove?: (id: string) => void;
    secondaryRemoveLabel?: string;
    secondaryRemoveIcon?: "archive" | "trash";
    /** Groups optional list-management actions behind one compact menu trigger. */
    showRemoveMenu?: boolean;
    hideProgressBar?: boolean;
    hideBookmark?: boolean;
    hideNewBadge?: boolean;
    hasMobileAudioShortcut?: boolean;
    enableUserState?: boolean;
    passage?: { id: string; match: string };
    navigationMode?: "preview" | "resume" | "read";
    titleDensity?: "default" | "app-compact";
    /** Size-aware title limits, enabled for shared cover cards by default. */
    showMoreTitleLines?: boolean;
    /** Shortens only the desktop title backdrop; leaves narrow screens unchanged. */
    reduceDesktopGradient?: boolean;
    priority?: boolean;
    imageSizes?: string;
    showDesktopQuickActions?: boolean;
    desktopQuickAction?: "default" | "resume";
    reflectionState?: "empty" | "saved";
    onReflectionClick?: () => void;
}

interface BaseContentCardProps extends ContentCardProps {
    isBookmarked?: boolean;
    progressPercentage?: number;
    showProgress?: boolean;
    onToggleBookmark?: () => void;
    href?: string;
}

const TYPE_ICONS: Record<ContentItem["type"], React.ComponentType<{ className?: string }>> = {
    podcast: Headphones,
    book: BookOpen,
    article: FileText,
    video: Video,
};

const AUTHOR_TYPOGRAPHY = "translate-z-0 max-w-[82%] break-words text-center font-medium uppercase leading-relaxed tracking-[0.1em] whitespace-normal text-white/86 drop-shadow-md text-[9px] md:text-[11px] md:tracking-[0.15em]";

// Offset coordinates stay stable while the card's existing press/hover transform runs.
function topWithinCard(element: HTMLElement, card: HTMLElement) {
    let top = 0;
    let current: HTMLElement | null = element;
    while (current && current !== card) {
        top += current.offsetTop;
        current = current.offsetParent as HTMLElement | null;
    }
    return current === card ? top : null;
}

function hasUsableProgress(progress: ReturnType<typeof useReadingProgress>["getProgress"] extends (itemId: string) => infer T ? T : never) {
    if (!progress) {
        return false;
    }

    return (
        Array.isArray(progress.completed)
        || typeof progress.maxSegmentIndex === "number"
        || typeof progress.lastSegmentIndex === "number"
        || typeof progress.lastReadAt === "string"
    );
}

function getContentCardHref(item: ContentItem, navigationMode: ContentCardProps["navigationMode"], hasProgress: boolean, passage?: ContentCardProps["passage"]) {
    if (navigationMode === "read" || (navigationMode === "resume" && hasProgress)) {
        const path = buildReadPath(item);
        if (!passage) return path;
        const params = new URLSearchParams({ passage: passage.id });
        if (passage.match) params.set("match", passage.match);
        return path + "?" + params;
    }

    return `/preview/${item.id}`;
}

function getContentCardLabel(href: string, title: string, hasAudioSummary: boolean) {
    const baseLabel = href.startsWith("/read/") ? `Read ${title}` : `Preview ${title}`;
    return hasAudioSummary ? `${baseLabel}. Audio summary available.` : baseLabel;
}

function getContentCardHook(item: ContentItem) {
    const quickMode = item.quick_mode_json;
    if (!quickMode || typeof quickMode !== "object" || Array.isArray(quickMode)) {
        return null;
    }

    const hook = (quickMode as { hook?: unknown }).hook;
    if (typeof hook !== "string") {
        return null;
    }

    return hook.trim() || null;
}

export const ContentCard = memo(function ContentCard({
    enableUserState = true,
    ...props
}: ContentCardProps) {
    if (!enableUserState) {
        return <BaseContentCard {...props} href={getContentCardHref(props.item, props.navigationMode, false, props.passage)} />;
    }

    return <InteractiveContentCard {...props} />;
});

const subscribeToHydration = () => () => {};
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

function InteractiveContentCard(props: ContentCardProps) {
    const {
        item,
        hideProgressBar = false,
        navigationMode = "preview",
    } = props;
    const { isInMyList, toggleMyList, getProgress } = useReadingProgress();
    // A streamed card may hydrate after the shared library provider has loaded.
    // Match its server HTML first, then expose current device/account state.
    const hydrated = useSyncExternalStore(subscribeToHydration, getClientHydrationSnapshot, getServerHydrationSnapshot);
    const isBookmarked = hydrated && isInMyList(item.id);
    const progress = hydrated ? getProgress(item.id) : null;
    const href = getContentCardHref(item, navigationMode, hasUsableProgress(progress), props.passage);
    const handleToggleBookmark = useCallback(async () => {
        if (!await toggleMyList(item.id)) return;
        toast.success(isBookmarked ? "Removed from Saved" : "Saved to Library");
    }, [isBookmarked, item.id, toggleMyList]);

    const percentage =
        progress && progress.totalSegments
            ? Math.min(
                100,
                Math.round((progress.completed?.length || 0) / progress.totalSegments * 100)
            )
            : 0;

    const showProgress = !hideProgressBar && !!progress && !progress.isCompleted && percentage > 0;

    return (
        <BaseContentCard
            {...props}
            isBookmarked={isBookmarked}
            progressPercentage={percentage}
            showProgress={showProgress}
            showCompletedBadge={props.showCompletedBadge || progress?.isCompleted}
            href={href}
            onToggleBookmark={handleToggleBookmark}
        />
    );
}

function BaseContentCard({
    item,
    onPreview,
    showCompletedBadge = false,
    onRemove,
    removeLabel = "Remove from list",
    removeIcon = "trash",
    onSecondaryRemove,
    secondaryRemoveLabel = "Remove from reading history",
    secondaryRemoveIcon = "trash",
    showRemoveMenu = false,
    hideBookmark = false,
    hideNewBadge = false,
    hasMobileAudioShortcut = false,
    isBookmarked = false,
    progressPercentage = 0,
    showProgress = false,
    onToggleBookmark,
    href = `/preview/${item.id}`,
    titleDensity = "default",
    showMoreTitleLines = true,
    reduceDesktopGradient = false,
    priority = false,
    imageSizes = CONTENT_CARD_IMAGE_SIZES,
    showDesktopQuickActions = false,
    desktopQuickAction = "default",
    reflectionState = "empty",
    onReflectionClick,
}: BaseContentCardProps) {
    const [prefetchOnIntent, setPrefetchOnIntent] = useState(false);
    const [isCoverLoaded, setIsCoverLoaded] = useState(false);
    const [isRemoveMenuOpen, setIsRemoveMenuOpen] = useState(false);
    const removeMenuRef = useRef<HTMLDivElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const authorFrameRef = useRef<HTMLDivElement>(null);
    const authorRef = useRef<HTMLParagraphElement>(null);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const captionRef = useRef<HTMLDivElement>(null);
    const Icon = TYPE_ICONS[item.type] || BookOpen;
    const RemoveIcon = removeIcon === "archive" ? Archive : Trash2;
    const SecondaryRemoveIcon = secondaryRemoveIcon === "archive" ? Archive : Trash2;

    const publicationDate = item.published_at ?? item.created_at;
    const publishedAt = publicationDate ? new Date(publicationDate) : null;
    const isNew = publishedAt ? publishedAt > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : false;
    const renderNewBadge = !hideNewBadge && isNew && !showCompletedBadge;
    const hasAudioSummary = Boolean(item.audio_url?.trim());
    const linkLabel = getContentCardLabel(href, item.title, hasAudioSummary);
    const showBookmarkButton = !hideBookmark && Boolean(onToggleBookmark);
    const showReflectionButton = Boolean(onReflectionClick);
    const hasSavedReflection = reflectionState === "saved";
    const contentHook = getContentCardHook(item);
    const isAppCompact = titleDensity === "app-compact";

    useEffect(() => {
        setIsCoverLoaded(false);
    }, [item.cover_image_url]);

    useEffect(() => {
        if (!isRemoveMenuOpen) {
            return;
        }

        const closeOnOutsidePointerDown = (event: PointerEvent) => {
            if (!removeMenuRef.current?.contains(event.target as Node)) {
                setIsRemoveMenuOpen(false);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsRemoveMenuOpen(false);
            }
        };

        document.addEventListener("pointerdown", closeOnOutsidePointerDown);
        document.addEventListener("keydown", closeOnEscape);

        return () => {
            document.removeEventListener("pointerdown", closeOnOutsidePointerDown);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [isRemoveMenuOpen]);

    useEffect(() => {
        const card = cardRef.current;
        const author = authorRef.current;
        const title = titleRef.current;
        const frame = authorFrameRef.current;
        const caption = captionRef.current;
        if (!item.author || !card || !author || !title || !frame || !caption) return;

        let active = true;
        const desktop = window.matchMedia?.("(min-width: 768px)");
        const update = () => {
            if (!active) return;
            if (desktop?.matches ?? window.innerWidth >= 768) {
                author.style.removeProperty("--content-card-author-lines");
                return;
            }
            if (!card.offsetWidth) return;
            const authorTop = topWithinCard(author, card);
            const titleTop = topWithinCard(title, card);
            const lineHeight = parseFloat(window.getComputedStyle(author).lineHeight);
            if (authorTop === null || titleTop === null || !Number.isFinite(lineHeight)) return;
            const available = titleTop - authorTop - 8;
            const lines = available >= 2 * lineHeight + 0.5 ? "2" : "1";
            if (author.style.getPropertyValue("--content-card-author-lines") !== lines) {
                author.style.setProperty("--content-card-author-lines", lines);
            }
        };
        // The full-credit sizing copy preserves the existing gradient's footprint.
        // Observing that frame, rather than the clipped text, avoids resize loops.
        const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
        for (const element of [card, title, frame, caption]) observer?.observe(element);
        desktop?.addEventListener("change", update);
        update();
        void document.fonts?.ready.then(update);
        return () => {
            active = false;
            observer?.disconnect();
            desktop?.removeEventListener("change", update);
            author.style.removeProperty("--content-card-author-lines");
        };
    }, [item.author, showMoreTitleLines, showReflectionButton, titleDensity]);

    const titleTypography = cn(
        "w-full font-serif font-medium text-white/95 transition-colors group-hover:text-white md:text-base md:leading-snug",
        isAppCompact ? "text-[0.92rem] leading-[1.16]" : "text-[0.95rem] leading-[1.18]",
    );
    const hookDescription = contentHook ? (
        <p
            aria-hidden="true"
            className="content-card-motion-hook hidden w-full translate-y-1 text-[10px] font-medium leading-snug text-white/76 opacity-0 drop-shadow-md transition-[opacity,transform] duration-300 md:mb-1 md:line-clamp-2 md:block md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 lg:text-[11px] motion-reduce:transition-none"
        >
            {contentHook}
        </p>
    ) : null;
    const titleHeading = (
        <h3 ref={titleRef} className={cn(titleTypography, showMoreTitleLines ? "content-card-expanded-title" : "line-clamp-3")}>
            {item.title}
        </h3>
    );

    return (
        <div ref={cardRef} onMouseEnter={() => setPrefetchOnIntent(true)} onFocus={() => setPrefetchOnIntent(true)} className={cn(
            "content-card-title-container content-card-motion-surface group relative block w-full overflow-hidden rounded-md bg-card ring-1 ring-transparent transition-[transform,box-shadow] duration-300 max-md:active:scale-[0.98] max-md:active:ring-white/30 max-md:active:shadow-[0_8px_20px_rgba(0,0,0,0.38)] max-md:duration-150 md:hover:z-10 md:hover:-translate-y-1 md:hover:ring-white/15 md:hover:shadow-[0_14px_32px_rgba(0,0,0,0.42)] md:group-focus-within:z-10 md:group-focus-within:-translate-y-1 md:group-focus-within:ring-white/15 md:group-focus-within:shadow-[0_14px_32px_rgba(0,0,0,0.42)] motion-reduce:active:scale-100 motion-reduce:transition-none",
            CONTENT_CARD_ASPECT_CLASS
        )}>
            <Link prefetch={!onPreview && prefetchOnIntent ? null : false} href={href}
                onClick={onPreview ? event => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    onPreview(event.currentTarget);
                } : undefined}
                className="absolute inset-0 z-10 rounded-md focus-ring">
                <span className="sr-only">{linkLabel}</span>
            </Link>

            {item.cover_image_url ? (
                <div className="absolute inset-0 h-full w-full">
                    <div
                        aria-hidden="true"
                        data-testid="content-card-image-loading"
                        data-cover-loaded={isCoverLoaded}
                        className={cn(
                            "pointer-events-none absolute inset-0 z-0 bg-gradient-to-br from-muted/70 via-secondary/55 to-card transition-opacity duration-300 motion-safe:animate-pulse motion-reduce:transition-none",
                            isCoverLoaded ? "opacity-0" : "opacity-100",
                        )}
                    />
                    <ResilientImage
                        src={item.cover_image_url}
                        alt={item.title}
                        fill
                        surface="content-card"
                        className={cn(
                            "content-card-motion-image brightness-[1.08] object-cover opacity-100 transition-transform duration-300 md:group-hover:scale-[1.035] md:group-focus-within:scale-[1.035] motion-reduce:transition-none",
                        )}
                        sizes={imageSizes}
                        priority={priority}
                        onLoad={() => setIsCoverLoaded(true)}
                        fallback={
                            <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-gradient-to-br from-muted via-card to-background">
                                <Icon className="size-16 text-muted-foreground" />
                            </div>
                        }
                    />
                </div>
            ) : (
                <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-gradient-to-br from-muted via-card to-background">
                    <Icon className="size-16 text-muted-foreground" />
                </div>
            )}

            {renderNewBadge ? (
                <div className="pointer-events-none absolute left-2 top-2 z-20 rounded-sm border border-white/10 bg-rose-600/90 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-white shadow-sm backdrop-blur-md md:px-2 md:text-[10px] md:tracking-wider">
                    NEW
                </div>
            ) : null}

            {showBookmarkButton || showReflectionButton ? (
                <div className="absolute right-2 top-2 z-20 flex items-center gap-2">
                    {showBookmarkButton ? (
                        <LibrarySaveButton
                            contentTitle={item.title}
                            isSaved={isBookmarked}
                            onToggle={() => {
                                onToggleBookmark?.();
                            }}
                            stopPropagation
                            className="content-card-motion-action focus-ring touch-target-44 inline-flex size-9 items-center justify-center rounded-full transition-colors duration-300 motion-reduce:transition-none"
                            savedClassName="text-primary opacity-100 hover:bg-primary/15"
                            unsavedClassName="content-card-hover-action text-white/70 opacity-100 hover:bg-black/35 hover:text-white"
                            savedIconClassName="size-5"
                            unsavedIconClassName="size-[18px]"
                        />
                    ) : null}
                    {showReflectionButton ? (
                        <button
                            type="button"
                            onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                onReflectionClick?.();
                            }}
                            className={cn(
                                "content-card-motion-action focus-ring touch-target-44 inline-flex size-9 items-center justify-center rounded-full transition-colors duration-300 motion-reduce:transition-none",
                                hasSavedReflection
                                    ? "text-primary hover:bg-primary/15"
                                    : "text-white/70 hover:bg-black/35 hover:text-white"
                            )}
                            aria-label={hasSavedReflection ? `Edit reflection for ${item.title}` : `Write reflection for ${item.title}`}
                            title={hasSavedReflection ? "Reflection saved" : "Write a reflection"}
                        >
                            <Lightbulb
                                className="size-[18px]"
                                fill={hasSavedReflection ? "currentColor" : "none"}
                                aria-hidden="true"
                            />
                        </button>
                    ) : null}
                </div>
            ) : null}

            {item.author ? (
                <div
                    ref={authorFrameRef}
                    className={cn(
                        "pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center bg-gradient-to-b from-black/70 via-black/25 to-transparent px-5 pb-5 md:px-8 md:pb-8",
                        showReflectionButton ? "pt-14 md:pt-16" : "pt-5 md:pt-10"
                    )}
                >
                    <p aria-hidden="true" className={cn(AUTHOR_TYPOGRAPHY, "invisible select-none")}>
                        {item.author}
                    </p>
                    <div className={cn(
                        "absolute inset-x-5 flex justify-center md:inset-x-8",
                        showReflectionButton ? "top-14 md:top-16" : "top-5 md:top-10"
                    )}>
                        <p ref={authorRef} className={cn(AUTHOR_TYPOGRAPHY, "content-card-author-credit")}>
                            {item.author}
                        </p>
                    </div>
                </div>
            ) : null}

            <div className="content-card-motion-overlay pointer-events-none absolute inset-0 rounded-md bg-black/40 opacity-0 transition-opacity duration-300 max-md:group-active:opacity-25 md:group-hover:opacity-100 md:group-focus-within:opacity-100 motion-reduce:transition-none" />

            <div ref={captionRef} className={cn(
                "pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/92 via-black/62 to-transparent px-3.5 pb-3.5 pt-14 md:p-4 md:pb-5 md:pt-20",
                reduceDesktopGradient && "md:bg-none",
            )}>
                {reduceDesktopGradient ? (
                    // Keep the fade above the visible copy: 5rem padding minus
                    // the extra 1.375rem title line leaves 3.625rem of headroom.
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 hidden bg-gradient-to-t from-black/92 via-black/62 to-transparent md:block md:[mask-image:linear-gradient(to_bottom,transparent_0.5rem,black_3.625rem)]"
                    />
                ) : null}
                <div className={cn("flex h-full flex-col justify-end gap-1", reduceDesktopGradient && "relative")}>
                    {showMoreTitleLines ? (
                        <div className="relative">
                            {/* Keep the original three-line backdrop footprint as the visible title grows upward. */}
                            <div aria-hidden="true" className="invisible flex select-none flex-col gap-1">
                                {hookDescription}
                                <span className={cn(titleTypography, "line-clamp-3")}>{item.title}</span>
                            </div>
                            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1">
                                {hookDescription}
                                {titleHeading}
                            </div>
                        </div>
                    ) : (
                        <>
                            {hookDescription}
                            {titleHeading}
                        </>
                    )}

                    <div
                        className={cn(
                            "relative w-full max-h-14 overflow-hidden md:max-h-12",
                            showDesktopQuickActions && "md:min-h-7",
                        )}
                    >
                        <div
                            className={cn(
                                "space-y-0.5 transition-opacity duration-200 motion-reduce:transition-none",
                                hasMobileAudioShortcut && "max-md:pr-10",
                                showDesktopQuickActions
                                    && "md:group-hover:opacity-0 md:group-focus-within:opacity-0",
                            )}
                        >
                            {item.category ? (
                                <p
                                    className={cn(
                                        "line-clamp-1 font-medium uppercase leading-relaxed tracking-[0.1em] text-white/70 drop-shadow-md md:text-[10px] md:tracking-widest",
                                        "text-[9px]"
                                    )}
                                >
                                    {item.category}
                                </p>
                            ) : null}
                            <p
                                className={cn(
                                    "flex w-full flex-wrap items-center gap-x-1 gap-y-0.5 font-medium uppercase leading-relaxed tracking-[0.1em] text-white/62 drop-shadow-md md:gap-x-1.5 md:text-[10px] md:tracking-widest",
                                    "text-[9px]"
                                )}
                            >
                                <span>{item.type}</span>
                                {item.duration_seconds ? (
                                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                                        <span className="opacity-40">•</span>
                                        <span>
                                            {Math.round(item.duration_seconds / 60) < 60
                                                ? `${Math.round(item.duration_seconds / 60)} min`
                                                : `${Math.floor(Math.round(item.duration_seconds / 60) / 60)}h ${Math.round(item.duration_seconds / 60) % 60 > 0
                                                    ? `${Math.round(item.duration_seconds / 60) % 60}m`
                                                    : ""
                                                }`}
                                        </span>
                                    </span>
                                ) : null}
                                {hasAudioSummary ? (
                                    <span className={cn("flex items-center gap-1.5 whitespace-nowrap", hasMobileAudioShortcut && "max-md:hidden")}>
                                        <span className="opacity-40">•</span>
                                        <Headphones className="size-3 text-white/70" aria-hidden="true" />
                                        <span className="sr-only">Audio summary available</span>
                                    </span>
                                ) : null}
                            </p>
                        </div>

                        {showDesktopQuickActions ? (
                            <div className="pointer-events-auto absolute inset-0 hidden items-end gap-1.5 opacity-0 transition-opacity duration-200 md:flex md:group-hover:opacity-100 md:group-focus-within:opacity-100 motion-reduce:transition-none">
                                {desktopQuickAction === "resume" ? (
                                    <Link
                                        prefetch={prefetchOnIntent ? null : false}
                                        href={buildReadPath(item)}
                                        aria-label={`Resume reading: ${item.title}`}
                                        className="focus-ring flex h-7 w-full items-center justify-center gap-1 rounded-sm bg-white px-2 text-[10px] font-bold text-black shadow-sm transition-colors hover:bg-white/90 motion-reduce:transition-none"
                                    >
                                        <Play className="size-3 fill-current" aria-hidden="true" />
                                        <span>Resume reading</span>
                                    </Link>
                                ) : (
                                    <>
                                        <Link
                                            prefetch={prefetchOnIntent ? null : false}
                                            href={buildReadPath(item)}
                                            aria-label={`Read summary: ${item.title}`}
                                            className="focus-ring flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded-sm bg-white px-2 text-[10px] font-bold text-black shadow-sm transition-colors hover:bg-white/90 motion-reduce:transition-none"
                                        >
                                            <BookOpen className="size-3" aria-hidden="true" />
                                            <span>Read</span>
                                        </Link>
                                        <Link
                                            prefetch={prefetchOnIntent ? null : false}
                                            href={`/preview/${item.id}`}
                                            aria-label={`Preview takeaways for ${item.title}`}
                                            className="focus-ring flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded-sm border border-white/25 bg-black/45 px-2 text-[10px] font-semibold text-white shadow-sm backdrop-blur-sm transition-colors hover:border-white/45 hover:bg-black/65 motion-reduce:transition-none"
                                        >
                                            <Info className="size-3" aria-hidden="true" />
                                            <span>Preview</span>
                                        </Link>
                                    </>
                                )}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>

            {showProgress || showCompletedBadge ? (
                <div
                    role={showCompletedBadge ? "img" : undefined}
                    aria-label={showCompletedBadge ? `${item.title} completed` : undefined}
                    className="absolute inset-x-px bottom-px z-40 h-1.5 rounded-b-[5px] bg-black/50 backdrop-blur-md"
                >
                    <div
                        className={cn(
                            "content-card-motion-progress h-full rounded-b-[5px] transition-all duration-300 motion-reduce:transition-none",
                            showCompletedBadge
                                ? "bg-primary/70 shadow-[0_0_4px_rgba(16,185,129,0.15)]"
                                : "bg-white/80 shadow-[0_0_4px_rgba(255,255,255,0.2)]",
                        )}
                        style={{ width: `${showCompletedBadge ? 100 : progressPercentage}%` }}
                    />
                </div>
            ) : null}

            {showRemoveMenu && (onRemove || onSecondaryRemove) ? (
                <div ref={removeMenuRef} className="absolute left-2 top-2 z-40">
                    <button
                        type="button"
                        onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setIsRemoveMenuOpen((isOpen) => !isOpen);
                        }}
                        className="content-card-hover-action focus-ring touch-target-44 flex rounded-full bg-black/50 p-1.5 text-white backdrop-blur-sm transition-colors hover:bg-black/70 motion-reduce:transition-none"
                        aria-label={`Manage ${item.title}`}
                        aria-expanded={isRemoveMenuOpen}
                        aria-haspopup="menu"
                    >
                        <Ellipsis className="size-4" aria-hidden="true" />
                    </button>

                    {isRemoveMenuOpen ? (
                        <div
                            role="menu"
                            aria-label={`Manage ${item.title}`}
                            className="absolute left-0 top-full mt-1.5 w-52 overflow-hidden rounded-md border border-white/15 bg-popover/95 p-1 text-popover-foreground shadow-xl backdrop-blur-md"
                        >
                            {onRemove ? (
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setIsRemoveMenuOpen(false);
                                        onRemove(item.id);
                                    }}
                                    className="focus-ring flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-white/10"
                                >
                                    <RemoveIcon className="size-3.5" aria-hidden="true" />
                                    {removeLabel}
                                </button>
                            ) : null}
                            {onSecondaryRemove ? (
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        setIsRemoveMenuOpen(false);
                                        onSecondaryRemove(item.id);
                                    }}
                                    className="focus-ring flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-medium text-red-200 transition-colors hover:bg-red-500/15 hover:text-red-100"
                                >
                                    <SecondaryRemoveIcon className="size-3.5" aria-hidden="true" />
                                    {secondaryRemoveLabel}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : onRemove ? (
                <button
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        onRemove(item.id);
                    }}
                    className={cn(
                        "content-card-hover-action focus-ring touch-target-44 absolute left-2 top-2 z-20 rounded-full bg-black/50 p-1.5 opacity-100 backdrop-blur-sm transition-all duration-300 motion-reduce:transition-none",
                        removeIcon === "archive" ? "hover:bg-white/20" : "hover:bg-red-500/80",
                    )}
                    title={removeLabel}
                    aria-label={removeLabel}
                >
                    <RemoveIcon className="size-4 text-white" />
                </button>
            ) : null}

            {!showRemoveMenu && onSecondaryRemove ? (
                <button
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        onSecondaryRemove(item.id);
                    }}
                    className={cn(
                        "content-card-hover-action focus-ring touch-target-44 absolute left-10 top-2 z-20 rounded-full bg-black/50 p-1.5 opacity-100 backdrop-blur-sm transition-all duration-300 motion-reduce:transition-none",
                        secondaryRemoveIcon === "archive" ? "hover:bg-white/20" : "hover:bg-red-500/80",
                    )}
                    title={secondaryRemoveLabel}
                    aria-label={secondaryRemoveLabel}
                >
                    <SecondaryRemoveIcon className="size-4 text-white" />
                </button>
            ) : null}

            <div className="content-card-motion-border pointer-events-none absolute inset-0 z-30 rounded-md border border-white/15 transition-colors max-md:group-active:border-white/40 motion-reduce:transition-none" />
            <div className="content-card-motion-border pointer-events-none absolute inset-0 z-30 rounded-md border-2 border-transparent transition-colors group-hover:border-primary/75 motion-reduce:transition-none" />
        </div>
    );
}
