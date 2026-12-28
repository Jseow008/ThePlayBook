"use client";

import { useAuthSessionIdentity } from "@/hooks/useAuthUser";
import { useInsights } from "@/hooks/useInsights";
import { InsightCard, InsightPaging } from "@/components/ai/InsightCards";
import { HighlightWaitError } from "@/lib/highlight-requests";
import { useNoteDraft } from "@/hooks/useNoteDraft";
import { NoteDraftStatus } from "@/components/reader/NoteDraftStatus";
import { navigateMenu, useInlineMenu } from "@/components/ui/menu-keyboard";
import { SavedNoteCopyButton } from "@/components/notes/SavedNoteCopyButton";
import { NotesTimestamp } from "@/components/notes/NotesTimestamp";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { SearchBox } from "@/components/ui/SearchBox";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
    BotMessageSquare,
    BookOpen,
    Check,
    ChevronDown,
    Edit3,
    Ellipsis,
    ExternalLink,
    Filter,
    Highlighter,
    Loader2,
    SlidersHorizontal,
    Trash2,
    X,
} from "lucide-react";
import {
    useDeleteHighlight,
    useInfiniteHighlights,
    useUpdateHighlight,
    type HighlightsPage,
    type HighlightWithContent,
} from "@/hooks/useHighlights";
import {
    useDeleteReflection,
    useReflections,
    useUpdateReflection,
    type ReflectionWithContent,
} from "@/hooks/useReflections";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { buildCanonicalReadPath } from "@/lib/content-paths";
import { HIGHLIGHT_COLOR_CLASSES, normalizeHighlightColor, type HighlightColor } from "@/lib/highlight-utils";
import type { NotesChatScope } from "@/components/notes/NotesAskPanel";
import { createNotesChatScope, serializeNotesChatScope } from "@/lib/notes-chat-scope";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";

type ItemTypeFilter = "all" | "note" | "highlight" | "reflection" | "insight";
type SortDirection = "newest" | "oldest";
type ColorFilter = "all" | "yellow" | "blue" | "green" | "red" | "purple";

interface BrainClientPageProps {
    initialOwnerId?: string;
    initialPage: HighlightsPage;
    initialReflections?: ReflectionWithContent[] | null;
    initialAskOpen?: boolean;
}

const COLOR_FILTER_OPTIONS: Array<{ value: ColorFilter; label: string }> = [
    { value: "all", label: "All colors" },
    { value: "yellow", label: "Yellow" },
    { value: "blue", label: "Blue" },
    { value: "green", label: "Green" },
    { value: "red", label: "Red" },
    { value: "purple", label: "Purple" },
];

const DEFAULT_SELECTED_ITEM = "all" as const;
const DEFAULT_SELECTED_TYPE: ItemTypeFilter = "all";
const DEFAULT_SELECTED_COLOR: ColorFilter = "all";
const DEFAULT_SORT: SortDirection = "newest";

function notesFilterParams(currentQuery: string, filters: {
    searchQuery: string;
    selectedItem: string;
    selectedType: ItemTypeFilter;
    selectedColor: ColorFilter;
    sortBy: SortDirection;
}) {
    const params = new URLSearchParams(currentQuery);
    if (filters.selectedType !== "insight" || filters.searchQuery || filters.selectedItem !== "all") params.delete("insightId");
    if (filters.selectedType === "insight") params.delete("ask");
    const values = {
        q: filters.searchQuery.trim(),
        item: filters.selectedItem === DEFAULT_SELECTED_ITEM ? "" : filters.selectedItem,
        type: filters.selectedType === DEFAULT_SELECTED_TYPE ? "" : filters.selectedType,
        color: filters.selectedColor === DEFAULT_SELECTED_COLOR ? "" : filters.selectedColor,
        sort: filters.sortBy === DEFAULT_SORT ? "" : filters.sortBy,
    };
    for (const [key, value] of Object.entries(values)) {
        if (value) params.set(key, value);
        else params.delete(key);
    }
    return params;
}

const VIRTUALIZATION_MIN_ITEMS = 60;
const VIRTUAL_ROW_ESTIMATE = 224;
const VIRTUAL_ROW_GAP = 12;
const VIRTUAL_OVERSCAN_PX = 720;
const NO_HIGHLIGHTS: HighlightWithContent[] = [];
const NO_REFLECTIONS: ReflectionWithContent[] = [];
const NOTE_EDITOR_COLORS: HighlightColor[] = ["yellow", "blue", "green", "red", "purple"];
const TYPE_FILTER_OPTIONS: Array<{ value: ItemTypeFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "note", label: "Notes" },
    { value: "highlight", label: "Highlights" },
    { value: "reflection", label: "Reflections" },
    { value: "insight", label: "AI insights" },
];

const NotesAskPanel = dynamic(
    () => import("@/components/notes/NotesAskPanel").then((mod) => mod.NotesAskPanel),
    {
        loading: () => (
            <div
                role="status"
                aria-label="Loading notes AI"
                aria-busy="true"
                className="min-h-[28rem] rounded-[28px] border border-border/50 bg-card/35 p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.02)] backdrop-blur-sm"
            >
                <div className="h-4 w-28 rounded-full bg-muted/50" />
                <div className="mt-5 space-y-3">
                    <div className="h-24 rounded-2xl bg-muted/30" />
                    <div className="h-20 rounded-2xl bg-muted/20" />
                    <div className="h-20 rounded-2xl bg-muted/20" />
                </div>
            </div>
        ),
    }
);

function getValidTypeFilter(value: string | null): ItemTypeFilter {
    return value === "note" || value === "highlight" || value === "reflection" || value === "insight" ? value : DEFAULT_SELECTED_TYPE;
}

function getValidSortDirection(value: string | null): SortDirection {
    return value === "oldest" ? value : DEFAULT_SORT;
}

function TypeFilterPills({
    value,
    onChange,
}: {
    value: ItemTypeFilter;
    onChange: (value: ItemTypeFilter) => void;
}) {
    return (
        <div
            role="group"
            aria-label="Filter saved items by type"
            className="grid grid-cols-6 gap-2 min-[465px]:flex min-[465px]:flex-wrap"
        >
            {TYPE_FILTER_OPTIONS.map((option) => {
                const isSelected = value === option.value;

                return (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        aria-pressed={isSelected}
                        className={cn(
                            "col-span-2 inline-flex min-h-11 items-center justify-center rounded-full border px-1.5 text-xs font-medium transition-colors app-focus-inset [overflow-wrap:anywhere] min-[465px]:px-3 lg:min-h-9 [&:nth-last-child(-n+2)]:col-span-3",
                            isSelected
                                ? "app-choice"
                                : "border-white/10 bg-card/35 text-foreground/78 hover:bg-card/55 hover:text-foreground"
                        )}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}

function getValidColorFilter(value: string | null): ColorFilter {
    return COLOR_FILTER_OPTIONS.some((option) => option.value === value)
        ? (value as ColorFilter)
        : DEFAULT_SELECTED_COLOR;
}

function getHighlightHref(item: HighlightWithContent) {
    if (!item.content_item?.id) {
        return null;
    }

    return `${buildCanonicalReadPath(item.content_item.id, item.content_item.title)}?highlightId=${item.id}`;
}

function buildScopeSummary({
    selectedItemTitle,
    selectedType,
    selectedColor,
    searchQuery,
}: {
    selectedItemTitle: string | null;
    selectedType: ItemTypeFilter;
    selectedColor: ColorFilter;
    searchQuery: string;
}) {
    const parts: string[] = [];

    if (selectedItemTitle) {
        parts.push(selectedItemTitle);
    }

    if (selectedType !== "all") {
        parts.push(selectedType === "insight" ? "AI insights only" : selectedType === "note" ? "notes only" : selectedType === "reflection" ? "reflections only" : "highlights only");
    }

    if (selectedColor !== "all") {
        parts.push(`${selectedColor} highlights`);
    }

    if (searchQuery.trim()) {
        parts.push(`search: "${searchQuery.trim()}"`);
    }

    return parts.join(" • ") || "All content";
}

function findStartIndex(offsets: number[], heights: number[], target: number) {
    let low = 0;
    let high = offsets.length - 1;
    let result = 0;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const itemBottom = offsets[mid] + heights[mid];

        if (itemBottom >= target) {
            result = mid;
            high = mid - 1;
        } else {
            low = mid + 1;
        }
    }

    return result;
}

function findEndIndex(offsets: number[], target: number) {
    let low = 0;
    let high = offsets.length - 1;
    let result = offsets.length - 1;

    while (low <= high) {
        const mid = Math.floor((low + high) / 2);

        if (offsets[mid] <= target) {
            result = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return result;
}

interface HighlightListItemProps {
    inlineActions: boolean;
    onCancelDelete: () => void;
    item: HighlightWithContent;
    deletePending: boolean;
    isDeleteArmed: boolean;
    onDelete: (id: string, itemType: "Note" | "Highlight") => void;
    onEdit: (item: HighlightWithContent) => void;
    onHeightChange?: (height: number) => void;
    style?: CSSProperties;
}

function HighlightListItem({
    inlineActions,
    onCancelDelete,
    item,
    deletePending,
    isDeleteArmed,
    onDelete,
    onEdit,
    onHeightChange,
    style,
}: HighlightListItemProps) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const { isOpen, setIsOpen, wrapperRef, triggerRef, onBlur, onTriggerKeyDown } = useInlineMenu();
    const menuOpen = !inlineActions && isOpen;
    useEffect(() => {
        if (inlineActions && isOpen) {
            if (isDeleteArmed) onCancelDelete();
            setIsOpen(false);
        }
        if (!inlineActions && !isOpen && isDeleteArmed) onCancelDelete();
    }, [inlineActions, isOpen, isDeleteArmed, onCancelDelete, setIsOpen]);
    const noteText = item.note_body?.trim() || null;
    const itemType = noteText ? "Note" : "Highlight";
    const normalizedColor = normalizeHighlightColor(item.color);
    const colorClasses = HIGHLIGHT_COLOR_CLASSES[normalizedColor];
    const href = getHighlightHref(item);
    const segmentTitle = item.segment?.title?.trim() || null;

    useEffect(() => {
        if (!onHeightChange) {
            return;
        }

        const node = rootRef.current;
        if (!node) {
            return;
        }

        const measure = () => {
            onHeightChange(Math.ceil(node.getBoundingClientRect().height));
        };

        measure();

        const resizeObserver = typeof ResizeObserver !== "undefined"
            ? new ResizeObserver(measure)
            : null;

        resizeObserver?.observe(node);

        return () => {
            resizeObserver?.disconnect();
        };
    }, [item.id, noteText, onHeightChange]);

    return (
        <div
            ref={rootRef}
            style={style}
            className={cn(style && "absolute left-0 right-0")}
        >
            <div className="group relative overflow-hidden rounded-2xl bg-background/30 ring-1 ring-white/8 transition-[background-color,box-shadow] hover:bg-card/40 hover:shadow-[0_18px_40px_-32px_rgba(255,255,255,0.28)]">
                <div
                    aria-hidden="true"
                    className={cn("absolute inset-y-0 left-0 w-[3px]", colorClasses.swatch)}
                />
                <div className="flex flex-col items-stretch gap-2 p-3 sm:p-4">
                    {href ? (
                        <Link
                            href={href}
                            className="min-w-0 flex-1 rounded-xl px-3 py-2 transition-colors hover:bg-background/35 app-focus"
                            aria-label={`${itemType} from ${segmentTitle || item.content_item?.title || "saved passage"}`}
                        >
                            <div className="flex items-start gap-3">
                                {item.content_item?.cover_image_url ? (
                                    <ResilientImage
                                        src={item.content_item.cover_image_url}
                                        surface="content-card"
                                        fallback={<div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card/60 text-muted-foreground"><BookOpen className="size-4" /></div>}
                                        alt=""
                                        width={32}
                                        height={32}
                                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-cover"
                                    />
                                ) : (
                                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card/60 text-muted-foreground">
                                        <BookOpen className="size-4" />
                                    </div>
                                )}

                                <div className="min-w-0 flex-1">
                                    <h3 className="line-clamp-2 text-[0.98rem] font-semibold tracking-[-0.01em] text-foreground">
                                        {item.content_item?.title || "Saved passage"}
                                    </h3>

                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.76rem] text-muted-foreground">
                                        {segmentTitle && (
                                            <span className="truncate">{segmentTitle}</span>
                                        )}
                                        {segmentTitle && (
                                            <span className="text-muted-foreground/40">•</span>
                                        )}
                                        <span className="rounded-full border border-white/10 bg-card/40 px-2 py-0.5 text-[0.68rem] font-medium uppercase tracking-[0.12em] text-foreground/78">
                                            {itemType}
                                        </span>
                                        <span className="text-muted-foreground/40">•</span>
                                        <NotesTimestamp createdAt={item.created_at} />
                                    </div>
                                </div>
                            </div>

                            <p className="mt-4 max-w-3xl line-clamp-3 text-[0.97rem] leading-6 text-foreground/92 italic">
                                &ldquo;{item.highlighted_text}&rdquo;
                            </p>

                            {noteText && (
                                <div className="mt-4 rounded-xl border border-white/8 bg-card/45 px-3.5 py-3">
                                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                        Your note
                                    </p>
                                    <p className="mt-1.5 line-clamp-4 max-w-3xl text-[0.88rem] leading-6 text-foreground/90">
                                        {noteText}
                                    </p>
                                </div>
                            )}
                        </Link>
                    ) : (
                        <div className="min-w-0 flex-1 px-3 py-2">
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card/60 text-muted-foreground">
                                    <BookOpen className="size-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3 className="line-clamp-2 text-[0.98rem] font-semibold tracking-[-0.01em] text-foreground">
                                        Saved passage
                                    </h3>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.76rem] text-muted-foreground">
                                        <span className="rounded-full border border-white/10 bg-card/40 px-2 py-0.5 text-[0.68rem] font-medium uppercase tracking-[0.12em] text-foreground/78">
                                            {itemType}
                                        </span>
                                        <span className="text-muted-foreground/40">•</span>
                                        <NotesTimestamp createdAt={item.created_at} />
                                    </div>
                                </div>
                            </div>
                            <p className="mt-4 max-w-3xl line-clamp-3 text-[0.97rem] leading-6 text-foreground/92 italic">
                                &ldquo;{item.highlighted_text}&rdquo;
                            </p>
                            {noteText && (
                                <div className="mt-4 rounded-xl border border-white/8 bg-card/45 px-3.5 py-3">
                                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                        Your note
                                    </p>
                                    <p className="mt-1.5 line-clamp-4 max-w-3xl text-[0.88rem] leading-6 text-foreground/90">
                                        {noteText}
                                    </p>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1 border-t app-divider pt-2 sm:mx-3 sm:mt-2 sm:gap-1.5">
                        {href && (
                            <Link
                                href={href}
                                className="mr-auto inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-foreground/90 transition-colors hover:bg-background/40 hover:text-foreground app-focus"
                            >
                                {item.source_replaced ? "View source" : "Open passage"}
                                <ExternalLink aria-hidden="true" className="size-4" />
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={() => onEdit(item)}
                            className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 bg-card/35 px-2.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-card/55 hover:text-foreground app-focus"
                            aria-label={noteText ? "Edit note" : "Add note"}
                        >
                            <Edit3 aria-hidden="true" className="size-3.5" />
                            <span>{noteText ? "Edit" : "Add"}</span>
                        </button>
                        <div className="relative" ref={wrapperRef} onBlur={onBlur}>
                            {!inlineActions && (
                                <button type="button" ref={triggerRef} aria-haspopup="menu" aria-expanded={menuOpen}
                                    aria-label={`More options for ${segmentTitle || item.content_item?.title || "saved passage"}`}
                                    className="app-focus inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                                    onKeyDown={onTriggerKeyDown} onClick={() => setIsOpen(!isOpen)}>
                                    <Ellipsis aria-hidden="true" className="size-5" />
                                </button>
                            )}
                            {(inlineActions || menuOpen) && (
                                <div role={menuOpen ? "menu" : "group"} aria-label="Saved passage actions"
                                    onKeyDown={menuOpen ? navigateMenu : undefined}
                                    className={menuOpen
                                        ? "app-popover absolute bottom-full right-0 z-10 mb-1 grid w-48 rounded-xl border border-border bg-popover p-1 shadow-lg"
                                        : "flex gap-1"}>
                                    <SavedNoteCopyButton item={item} passageHref={href} onMenuCopy={menuOpen ? () => {
                                        setIsOpen(false);
                                        if (wrapperRef.current?.contains(document.activeElement)) {
                                            triggerRef.current?.focus({ preventScroll: true });
                                        }
                                    } : undefined} />
                                    <button
                                        type="button"
                                        role={menuOpen ? "menuitem" : undefined}
                                        onClick={() => onDelete(item.id, itemType)}
                                        disabled={deletePending}
                                        className={cn(
                                            "app-focus inline-flex min-h-11 items-center gap-2 rounded-md p-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                                            menuOpen ? "text-red-400 hover:bg-destructive/10" : "size-11 justify-center text-muted-foreground hover:bg-destructive/10 hover:text-red-400",
                                            isDeleteArmed && "bg-destructive/12 text-red-400"
                                        )}
                                        aria-label={isDeleteArmed ? `Confirm delete ${itemType.toLowerCase()}` : `Delete ${itemType.toLowerCase()}`}
                                        title={isDeleteArmed ? `Click again to delete this ${itemType.toLowerCase()}` : `Delete ${itemType.toLowerCase()}`}
                                    >
                                        {isDeleteArmed ? <X className="size-4" /> : <Trash2 className="size-4" />}
                                        {menuOpen && (isDeleteArmed ? "Confirm delete" : `Delete ${itemType.toLowerCase()}`)}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ReflectionListItem({
    item,
    deletePending,
    isDeleteArmed,
    onDelete,
    onEdit,
}: {
    item: ReflectionWithContent;
    deletePending: boolean;
    isDeleteArmed: boolean;
    onDelete: (id: string) => void;
    onEdit: (item: ReflectionWithContent) => void;
}) {
    const href = item.content_item
        ? `${buildCanonicalReadPath(item.content_item.id, item.content_item.title)}?reflection=1`
        : null;

    const content = (
        <>
            <div className="flex items-start gap-3">
                {item.content_item?.cover_image_url ? (
                    <ResilientImage
                        src={item.content_item.cover_image_url}
                        surface="content-card"
                        fallback={<div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card/60 text-muted-foreground"><BookOpen className="size-4" /></div>}
                        alt=""
                        width={32}
                        height={32}
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-cover"
                    />
                ) : (
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card/60 text-muted-foreground">
                        <BookOpen className="size-4" />
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-1 text-[0.98rem] font-semibold tracking-[-0.01em] text-foreground">
                        {item.content_item?.title || "Saved reflection"}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.76rem] text-muted-foreground">
                        <span className="rounded-full border border-white/10 bg-card/40 px-2 py-0.5 text-[0.68rem] font-medium uppercase tracking-[0.12em] text-foreground/78">Reflection</span>
                        <span className="text-muted-foreground/40">•</span>
                        <NotesTimestamp createdAt={item.created_at} />
                    </div>
                </div>
            </div>
            <div className="mt-4 rounded-xl border border-white/8 bg-card/45 px-3.5 py-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Your reflection
                </p>
                <p className="mt-1.5 max-w-3xl text-[0.88rem] leading-6 text-foreground/92">{item.reflection_text}</p>
            </div>
        </>
    );

    return (
        <div className="group relative overflow-hidden rounded-2xl bg-background/30 ring-1 ring-white/8 transition-[background-color,box-shadow] hover:bg-card/40 hover:shadow-[0_18px_40px_-32px_rgba(255,255,255,0.28)]">
            <div aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-primary" />
            <div className="flex items-start gap-2 p-3 sm:p-4">
                {href ? (
                    <Link href={href} className="min-w-0 flex-1 rounded-xl px-3 py-2 transition-colors hover:bg-background/35 app-focus" aria-label={`Open reflection for ${item.content_item?.title || "this read"}`}>
                        {content}
                    </Link>
                ) : <div className="min-w-0 flex-1 px-3 py-2">{content}</div>}
                <div className="mt-0.5 flex shrink-0 self-start items-center gap-1 sm:gap-1.5">
                    <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-card/35 px-2.5 py-1.5 text-[0.72rem] font-medium text-foreground/85 transition-colors hover:bg-card/55 hover:text-foreground app-focus"
                        aria-label="Edit reflection"
                    >
                        <Edit3 className="size-3.5" />
                        <span>Edit</span>
                    </button>
                    {href && (
                    <Link href={href} className="mt-0.5 rounded-md p-2 text-muted-foreground transition-colors hover:bg-background/40 hover:text-foreground app-focus" aria-label="Open reflection in reader">
                        <ExternalLink className="size-4" />
                    </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        disabled={deletePending}
                        className={cn(
                            "rounded-md p-2 transition-colors focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-60",
                            isDeleteArmed
                                ? "bg-destructive/12 text-destructive hover:bg-destructive/18"
                                : "text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        )}
                        aria-label={isDeleteArmed ? "Confirm delete reflection" : "Delete reflection"}
                        title={isDeleteArmed ? "Click again to delete this reflection" : "Delete reflection"}
                    >
                        {isDeleteArmed ? <X className="size-4" /> : <Trash2 className="size-4" />}
                    </button>
                </div>
            </div>
        </div>
    );
}

interface NoteEditorOverlayProps {
    item: HighlightWithContent | null;
    draftNote: string;
    draftColor: HighlightColor;
    canSave: boolean;
    isSaving: boolean;
    onClose: () => void;
    onDraftNoteChange: (value: string) => void;
    onDraftColorChange: (value: HighlightColor) => void;
    onClearDraft: () => void;
    onCancel: () => void;
    draftStatus: React.ReactNode;
    draftReadOnly: boolean;
    onSave: () => void;
}

function NoteEditorOverlay({
    item,
    draftNote,
    draftColor,
    canSave,
    isSaving,
    onClose,
    onCancel,
    draftStatus,
    draftReadOnly,
    onDraftNoteChange,
    onDraftColorChange,
    onClearDraft,
    onSave,
}: NoteEditorOverlayProps) {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    useOverlayInteractions({
        enabled: item !== null,
        containerRef: dialogRef,
        initialFocusRef: textareaRef,
        onEscape: isSaving ? undefined : onClose,
        isolateBackground: true,
        scrollLock: { lockDocumentElement: true },
    });

    if (!item) {
        return null;
    }

    const noteText = item.note_body?.trim() || "";
    const isExistingNote = noteText.length > 0;
    const colorClasses = HIGHLIGHT_COLOR_CLASSES[draftColor];
    const segmentTitle = item.segment?.title?.trim() || null;

    return createPortal(
        <div className={cn("fixed inset-0", OVERLAY_LAYER_CLASS.panel)}>
            <button
                type="button"
                aria-label="Close note editor"
                onClick={onClose}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />

            <div className="absolute inset-x-0 bottom-0 flex justify-center px-0 sm:inset-0 sm:items-center sm:px-4">
                <div
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="note-editor-title"
                    tabIndex={-1}
                    className="relative flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-white/10 bg-background/96 shadow-[0_-20px_60px_-28px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:rounded-[1.75rem]"
                >
                    <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/14 sm:hidden" />

                    <div className="flex items-start justify-between gap-4 border-b app-divider px-5 pb-4 pt-4 sm:px-6 sm:pt-5">
                        <div className="min-w-0">
                            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                                {isExistingNote ? "Edit note" : "Add note"}
                            </p>
                            <h2
                                id="note-editor-title"
                                className="mt-1 line-clamp-1 text-lg font-semibold text-foreground"
                            >
                                {item.content_item?.title || "Saved passage"}
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {segmentTitle || "Saved highlight"}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground app-focus"
                            aria-label="Close note editor"
                        >
                            <X className="size-4" />
                        </button>
                    </div>

                    <div className="flex max-h-[78vh] flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6">
                        <div className={cn("rounded-2xl border bg-card/40 p-4", colorClasses.border)}>
                            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                Highlight
                            </p>
                            <p className="mt-2 text-[0.96rem] leading-7 text-foreground/92 italic">
                                &ldquo;{item.highlighted_text}&rdquo;
                            </p>
                        </div>

                        <div>
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                    Highlight color
                                </p>
                                <span className="text-xs text-muted-foreground">
                                    Saved highlight stays linked
                                </span>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2">
                                {NOTE_EDITOR_COLORS.map((color) => (
                                    <button
                                        key={color}
                                        type="button"
                                        onClick={() => onDraftColorChange(color)}
                                        className={cn(
                                            "flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition-colors app-focus",
                                            draftColor === color
                                                ? "border-white/20 bg-card/70 text-foreground"
                                                : "border-white/10 bg-card/35 text-muted-foreground hover:bg-card/50 hover:text-foreground",
                                        )}
                                        aria-label={`Set highlight color to ${color}`}
                                        aria-pressed={draftColor === color}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={cn("size-2.5 rounded-full", HIGHLIGHT_COLOR_CLASSES[color].swatch)}
                                        />
                                        <span className="capitalize">{color}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            {draftStatus}
                            <div className="flex items-center justify-between gap-3">
                                <label
                                    htmlFor="note-editor-textarea"
                                    className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                                >
                                    Your note
                                </label>
                                <button
                                    type="button"
                                    onClick={onClearDraft}
                                    disabled={draftNote.length === 0}
                                    className="text-xs text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Clear
                                </button>
                            </div>

                            <textarea
                                ref={textareaRef}
                                id="note-editor-textarea"
                                readOnly={draftReadOnly}
                                value={draftNote}
                                onChange={(event) => onDraftNoteChange(event.target.value)}
                                placeholder="Capture what matters about this passage."
                                className="mt-3 min-h-40 w-full rounded-2xl border app-field bg-card/35 px-4 py-3 text-sm leading-6 text-foreground placeholder:text-muted-foreground app-focus resize-none"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t app-divider bg-background/92 px-5 py-4 safe-area-pb-md sm:px-6 sm:pb-4">
                        <button
                            type="button"
                            onClick={onCancel}
                            className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-foreground/84 transition-colors hover:bg-card/50 hover:text-foreground"
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            onClick={onSave}
                            disabled={isSaving || !canSave}
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                            {isExistingNote ? "Save changes" : "Save note"}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}

function ReflectionEditorOverlay({
    item,
    draftReflection,
    canSave,
    isSaving,
    onClose,
    onDraftChange,
    onSave,
}: {
    item: ReflectionWithContent | null;
    draftReflection: string;
    canSave: boolean;
    isSaving: boolean;
    onClose: () => void;
    onDraftChange: (value: string) => void;
    onSave: () => void;
}) {
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    useOverlayInteractions({
        enabled: item !== null,
        containerRef: dialogRef,
        initialFocusRef: textareaRef,
        onEscape: isSaving ? undefined : onClose,
        isolateBackground: true,
        scrollLock: { lockDocumentElement: true },
    });

    if (!item) {
        return null;
    }

    return createPortal(
        <div className={cn("fixed inset-0", OVERLAY_LAYER_CLASS.panel)}>
            <button
                type="button"
                aria-label="Close reflection editor"
                onClick={onClose}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />
            <div className="absolute inset-x-0 bottom-0 flex justify-center px-0 sm:inset-0 sm:items-center sm:px-4">
                <div
                    ref={dialogRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="reflection-editor-title"
                    tabIndex={-1}
                    className="relative flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-white/10 bg-background/96 shadow-[0_-20px_60px_-28px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:rounded-[1.75rem]"
                >
                    <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/14 sm:hidden" />
                    <div className="flex items-start justify-between gap-4 border-b app-divider px-5 pb-4 pt-4 sm:px-6 sm:pt-5">
                        <div className="min-w-0">
                            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Edit reflection</p>
                            <h2 id="reflection-editor-title" className="mt-1 line-clamp-1 text-lg font-semibold text-foreground">
                                {item.content_item?.title || "Saved reflection"}
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">{item.prompt}</p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-full p-2 text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground app-focus"
                            aria-label="Close reflection editor"
                        >
                            <X className="size-4" />
                        </button>
                    </div>
                    <div className="flex max-h-[78vh] flex-col gap-5 overflow-y-auto px-5 py-5 sm:px-6">
                        <div>
                            <div className="flex items-center justify-between gap-3">
                                <label htmlFor="reflection-editor-textarea" className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                    Your reflection
                                </label>
                                <span className="text-xs text-muted-foreground">{draftReflection.length} / 1,000</span>
                            </div>
                            <textarea
                                ref={textareaRef}
                                id="reflection-editor-textarea"
                                value={draftReflection}
                                onChange={(event) => onDraftChange(event.target.value)}
                                maxLength={1_000}
                                className="mt-3 min-h-40 w-full resize-none rounded-2xl border app-field bg-card/35 px-4 py-3 text-sm leading-6 text-foreground placeholder:text-muted-foreground app-focus"
                            />
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t app-divider bg-background/92 px-5 py-4 safe-area-pb-md sm:px-6 sm:pb-4">
                        <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-foreground/84 transition-colors hover:bg-card/50 hover:text-foreground">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={onSave}
                            disabled={isSaving || !canSave}
                            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSaving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                            Save changes
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
}

export function BrainClientPage({ initialOwnerId, initialPage, initialReflections, initialAskOpen = false }: BrainClientPageProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
    const [selectedItem, setSelectedItem] = useState<string | "all">(searchParams.get("item") ?? DEFAULT_SELECTED_ITEM);
    const [selectedType, setSelectedType] = useState<ItemTypeFilter>(getValidTypeFilter(searchParams.get("type")));
    const [selectedColor, setSelectedColor] = useState<ColorFilter>(getValidColorFilter(searchParams.get("color")));
    const [sortBy, setSortBy] = useState<SortDirection>(getValidSortDirection(searchParams.get("sort")));
    const [isAskOpen, setIsAskOpen] = useState(initialAskOpen);
    // Keep this aligned with the lg: sidebar and panel CSS below.
    const inlineActions = useMediaQuery(VIEWPORT_QUERIES.readerInteractionDesktop);
    const isNotesAskSidebarAvailable = useMediaQuery(VIEWPORT_QUERIES.notesAskSidebarAvailable);
    const [isFilterBarCompact, setIsFilterBarCompact] = useState(false);
    const [isMobileFiltersExpanded, setIsMobileFiltersExpanded] = useState(false);
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(searchParams.get("q") ?? "");
    const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
    const [itemHeights, setItemHeights] = useState<Record<number, number>>({});
    const [virtualRange, setVirtualRange] = useState({ start: 0, end: 0 });
    const [editingHighlight, setEditingHighlight] = useState<HighlightWithContent | null>(null);
    const noteDraft = useNoteDraft(editingHighlight);
    const { note: draftNote, color: draftColor, setNote: setDraftNote, setColor: setDraftColor } = noteDraft;
    const [editingReflection, setEditingReflection] = useState<ReflectionWithContent | null>(null);
    const [draftReflection, setDraftReflection] = useState("");
    const askToggleButtonRef = useRef<HTMLButtonElement | null>(null);
    const listContainerRef = useRef<HTMLDivElement | null>(null);
    const shouldRestoreAskFocusRef = useRef(false);
    const scrollFrameRef = useRef<number | null>(null);
    const deleteArmTimeoutRef = useRef<number | null>(null);
    const [notesContextId, setNotesContextId] = useState<string | null>(searchParams.get("notesContext"));
    const [registeredNotesContext, setRegisteredNotesContext] = useState<string | null>(null);
    const searchDebounceRef = useRef<number | null>(null);
    const previousSearchParamsRef = useRef<string | null>(null);
    const skipUrlWriteRef = useRef(false);
    const shouldRespectInitialAskOpenRef = useRef(initialAskOpen);
    const deleteHighlight = useDeleteHighlight();
    const updateHighlight = useUpdateHighlight();
    const deleteReflection = useDeleteReflection();
    const updateReflection = useUpdateReflection();
    const { user, sessionEpoch } = useAuthSessionIdentity();
    const insightsOnly = selectedType === "insight";
    const showInsights = insightsOnly || (selectedType === "all" && selectedColor === "all");
    const focusInsight = insightsOnly && !debouncedSearchQuery && selectedItem === "all" ? searchParams.get("insightId") : null;
    const insights = useInsights(showInsights ? user?.id : undefined, {
        content: selectedItem === "all" ? undefined : selectedItem, q: debouncedSearchQuery.trim(),
        id: focusInsight || undefined, direction: sortBy,
    }, sessionEpoch, "editable");
    const showHighlights = !insightsOnly && selectedType !== "reflection";
    const hasReflectionCompatibleFilters = !searchQuery.trim()
        && selectedColor === DEFAULT_SELECTED_COLOR
        && sortBy === DEFAULT_SORT;
    const showReflections = hasReflectionCompatibleFilters && (selectedType === "all" || selectedType === "reflection");
    const highlightItemType = selectedType === "note" || selectedType === "highlight" ? selectedType : undefined;
    const highlightColor = selectedType === "reflection" || selectedColor === "all" ? undefined : selectedColor;
    const highlightSearchIsDefault = !debouncedSearchQuery.trim()
        && selectedItem === DEFAULT_SELECTED_ITEM
        && !highlightItemType
        && !highlightColor
        && sortBy === DEFAULT_SORT;
    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading: highlightsLoading,
        isError: highlightsError,
        isPending: highlightsPending,
        fetchStatus: highlightsFetchStatus,
        errorUpdatedAt: highlightsErrorUpdatedAt,
        refetch: retryHighlights,
    } = useInfiniteHighlights(selectedItem === DEFAULT_SELECTED_ITEM ? undefined : selectedItem, {
        initialPage: highlightSearchIsDefault && initialPage.data.length > 0 ? initialPage : undefined,
        enabled: showHighlights,
        query: debouncedSearchQuery,
        itemType: highlightItemType,
        color: highlightColor,
        sort: sortBy,
    });
    const {
        data: reflections = NO_REFLECTIONS,
        isLoading: reflectionsLoading,
        isPending: reflectionsPending,
        isError: reflectionsError,
        fetchStatus: reflectionsFetchStatus,
        errorUpdatedAt: reflectionsErrorUpdatedAt,
        refetch: retryReflections,
    } = useReflections(
        selectedItem === DEFAULT_SELECTED_ITEM ? undefined : selectedItem,
        selectedItem === DEFAULT_SELECTED_ITEM ? initialReflections ?? undefined : undefined,
        initialOwnerId,
    );

    const highlightsFailed = showHighlights && highlightsError;
    const reflectionsFailed = showReflections && reflectionsError;
    // Retrying a query without data temporarily resets its error status to pending.
    const highlightsRetrying = showHighlights && highlightsFetchStatus !== "idle" && highlightsErrorUpdatedAt > 0
        && (highlightsPending || highlightsError);
    const reflectionsRetrying = showReflections && reflectionsFetchStatus !== "idle" && reflectionsErrorUpdatedAt > 0
        && (reflectionsPending || reflectionsError);
    const retryingNotes = highlightsRetrying || reflectionsRetrying;
    const notesLoading = (showHighlights && highlightsLoading) || (showReflections && (
        reflectionsLoading || (initialReflections === null && selectedItem === DEFAULT_SELECTED_ITEM && reflectionsPending)
    ));

    const highlights = useMemo(
        () => data?.pages.flatMap((page) => page.data) ?? (highlightSearchIsDefault ? initialPage.data : []),
        [data, highlightSearchIsDefault, initialPage.data]
    );

    useEffect(() => {
        const timeoutId = window.setTimeout(() => {
            searchDebounceRef.current = null;
            setDebouncedSearchQuery(searchQuery);
        }, 180);

        searchDebounceRef.current = timeoutId;
        return () => window.clearTimeout(timeoutId);
    }, [searchQuery]);

    useEffect(() => {
        const updateCompactState = () => {
            setIsFilterBarCompact(window.scrollY > 72);
        };

        updateCompactState();
        window.addEventListener("scroll", updateCompactState, { passive: true });

        return () => {
            window.removeEventListener("scroll", updateCompactState);
        };
    }, []);

    useEffect(() => {
        if (isAskOpen || !shouldRestoreAskFocusRef.current) {
            return;
        }

        shouldRestoreAskFocusRef.current = false;
        requestAnimationFrame(() => askToggleButtonRef.current?.focus());
    }, [isAskOpen]);

    useEffect(() => {
        if (!armedDeleteId) {
            if (deleteArmTimeoutRef.current !== null) {
                window.clearTimeout(deleteArmTimeoutRef.current);
                deleteArmTimeoutRef.current = null;
            }
            return;
        }

        deleteArmTimeoutRef.current = window.setTimeout(() => {
            setArmedDeleteId(null);
            deleteArmTimeoutRef.current = null;
        }, 3200);

        return () => {
            if (deleteArmTimeoutRef.current !== null) {
                window.clearTimeout(deleteArmTimeoutRef.current);
                deleteArmTimeoutRef.current = null;
            }
        };
    }, [armedDeleteId]);

    useEffect(() => {
        const currentQuery = searchParams.toString();
        // A native history update may already be ahead of this render's snapshot.
        if (currentQuery !== new URLSearchParams(window.location.search).toString()) return;
        if (previousSearchParamsRef.current === currentQuery) {
            return;
        }
        previousSearchParamsRef.current = currentQuery;
        // Apply external navigation to local controls before reflecting them back.
        skipUrlWriteRef.current = true;

        const nextSearchQuery = searchParams.get("q") ?? "";
        const nextSelectedItem = searchParams.get("item") ?? DEFAULT_SELECTED_ITEM;
        const nextSelectedType = getValidTypeFilter(searchParams.get("type"));
        const nextSelectedColor = nextSelectedType === "reflection" || nextSelectedType === "insight"
            ? DEFAULT_SELECTED_COLOR
            : getValidColorFilter(searchParams.get("color"));
        const nextSortBy = getValidSortDirection(searchParams.get("sort"));
        const nextAskValue = searchParams.get("ask");
        setNotesContextId(searchParams.get("notesContext"));
        const shouldSyncAskOpen = nextAskValue !== null || !shouldRespectInitialAskOpenRef.current;
        const nextAskOpen = nextAskValue === "1" && nextSelectedType !== "insight";

        setSearchQuery((current) => (current === nextSearchQuery ? current : nextSearchQuery));
        setDebouncedSearchQuery((current) => (current === nextSearchQuery ? current : nextSearchQuery));
        setSelectedItem((current) => (current === nextSelectedItem ? current : nextSelectedItem));
        setSelectedType((current) => (current === nextSelectedType ? current : nextSelectedType));
        setSelectedColor((current) => (current === nextSelectedColor ? current : nextSelectedColor));
        setSortBy((current) => (current === nextSortBy ? current : nextSortBy));

        if (shouldSyncAskOpen) {
            setIsAskOpen((current) => (current === nextAskOpen ? current : nextAskOpen));
        }

        shouldRespectInitialAskOpenRef.current = false;
    }, [searchParams]);

    useEffect(() => {
        if (skipUrlWriteRef.current) {
            skipUrlWriteRef.current = false;
            return;
        }
        const params = notesFilterParams(window.location.search, {
            searchQuery: debouncedSearchQuery, selectedItem, selectedType, selectedColor, sortBy,
        });

        if (notesContextId) params.set("notesContext", notesContextId);
        const nextQuery = params.toString();
        const currentQuery = new URLSearchParams(window.location.search).toString();

        if (nextQuery !== currentQuery) {
            window.history.replaceState(null, "", nextQuery ? `${pathname}?${nextQuery}` : pathname);
        }
    }, [
        debouncedSearchQuery,
        pathname,
        searchParams,
        selectedColor,
        selectedItem,
        selectedType,
        sortBy,
        notesContextId,
    ]);

    const uniqueItems = useMemo(() => {
        const map = new Map<string, { id: string; title: string }>();
        highlights.forEach((highlight) => {
            if (highlight.content_item?.id) {
                map.set(highlight.content_item.id, {
                    id: highlight.content_item.id,
                    title: highlight.content_item.title,
                });
            }
        });
        reflections.forEach((reflection) => {
            if (reflection.content_item?.id) {
                map.set(reflection.content_item.id, {
                    id: reflection.content_item.id,
                    title: reflection.content_item.title,
                });
            }
        });
        for (const { source } of insights.rows) {
            if ("contentId" in source) map.set(source.contentId, { id: source.contentId, title: source.title });
        }
        return Array.from(map.values());
    }, [highlights, reflections, insights.rows]);

    // Highlight filters are applied by the account-bound API before paging.
    // Do not re-filter loaded pages locally: that would present partial results
    // as a complete note search.
    // Highlights may remain in React Query's cache when its query is disabled.
    // Reflections use their own account/content scope; never render cached
    // highlights under the Reflections filter.
    const filteredHighlights = showHighlights ? highlights : NO_HIGHLIGHTS;

    const filteredReflections = useMemo(() => {
        if (!showReflections) return NO_REFLECTIONS;

        const normalizedQuery = searchQuery.trim().toLowerCase();

        return [...reflections]
            .filter((reflection) => {
                const matchesSearch = !normalizedQuery
                    || reflection.reflection_text.toLowerCase().includes(normalizedQuery)
                    || reflection.content_item?.title.toLowerCase().includes(normalizedQuery);
                const matchesItem = selectedItem === "all" || reflection.content_item_id === selectedItem;
                const matchesType = selectedType === "all" || selectedType === "reflection";
                return matchesSearch && matchesItem && matchesType;
            })
            .sort((left, right) => {
                const leftDate = new Date(left.created_at).getTime();
                const rightDate = new Date(right.created_at).getTime();
                return sortBy === "newest" ? rightDate - leftDate : leftDate - rightDate;
            });
    }, [reflections, searchQuery, selectedItem, selectedType, showReflections, sortBy]);
    const reflectionSearchUnavailable = selectedType === "reflection" && !hasReflectionCompatibleFilters;

    const shouldVirtualize = filteredHighlights.length >= VIRTUALIZATION_MIN_ITEMS;

    useEffect(() => {
        setItemHeights({});
        setVirtualRange({
            start: 0,
            end: shouldVirtualize
                ? Math.min(filteredHighlights.length - 1, 11)
                : Math.max(filteredHighlights.length - 1, 0),
        });
    }, [filteredHighlights, shouldVirtualize]);

    const virtualMetrics = useMemo(() => {
        const offsets: number[] = [];
        const heights: number[] = [];
        let totalHeight = 0;

        filteredHighlights.forEach((_, index) => {
            offsets.push(totalHeight);
            const height = itemHeights[index] ?? VIRTUAL_ROW_ESTIMATE;
            heights.push(height);
            totalHeight += height + VIRTUAL_ROW_GAP;
        });

        if (filteredHighlights.length > 0) {
            totalHeight -= VIRTUAL_ROW_GAP;
        }

        return { offsets, heights, totalHeight };
    }, [filteredHighlights, itemHeights]);

    useEffect(() => {
        if (!shouldVirtualize) {
            return;
        }

        const updateVisibleRange = () => {
            const container = listContainerRef.current;
            if (!container || virtualMetrics.offsets.length === 0) {
                return;
            }

            const rect = container.getBoundingClientRect();
            const visibleTop = Math.max(0, -rect.top - VIRTUAL_OVERSCAN_PX);
            const visibleBottom = Math.max(0, -rect.top + window.innerHeight + VIRTUAL_OVERSCAN_PX);
            const start = findStartIndex(virtualMetrics.offsets, virtualMetrics.heights, visibleTop);
            const end = findEndIndex(virtualMetrics.offsets, visibleBottom);

            setVirtualRange((current) => (
                current.start === start && current.end === end
                    ? current
                    : { start, end }
            ));
        };

        const scheduleUpdate = () => {
            if (scrollFrameRef.current !== null) {
                window.cancelAnimationFrame(scrollFrameRef.current);
            }

            scrollFrameRef.current = window.requestAnimationFrame(() => {
                updateVisibleRange();
            });
        };

        updateVisibleRange();
        window.addEventListener("scroll", scheduleUpdate, { passive: true });
        window.addEventListener("resize", scheduleUpdate);

        return () => {
            if (scrollFrameRef.current !== null) {
                window.cancelAnimationFrame(scrollFrameRef.current);
                scrollFrameRef.current = null;
            }
            window.removeEventListener("scroll", scheduleUpdate);
            window.removeEventListener("resize", scheduleUpdate);
        };
    }, [shouldVirtualize, virtualMetrics]);

    const hasFilters =
        searchQuery.trim().length > 0
        || selectedItem !== DEFAULT_SELECTED_ITEM
        || selectedType !== DEFAULT_SELECTED_TYPE
        || selectedColor !== DEFAULT_SELECTED_COLOR;

    const hasCustomSort = sortBy !== DEFAULT_SORT;
    const hasActiveControls = hasFilters || hasCustomSort;

    const selectedItemTitle = useMemo(
        () => uniqueItems.find((item) => item.id === selectedItem)?.title ?? null,
        [selectedItem, uniqueItems]
    );

    const activeFilterChips = useMemo(() => {
        const chips: Array<{
            key: string;
            label: string;
            onRemove: () => void;
        }> = [];

        if (searchQuery.trim()) {
            chips.push({
                key: "q",
                label: `Search: "${searchQuery.trim()}"`,
                onRemove: () => setSearchQuery(""),
            });
        }

        if (selectedItem !== DEFAULT_SELECTED_ITEM) {
            chips.push({
                key: "item",
                label: selectedItemTitle ? `Content: ${selectedItemTitle}` : "Content filter",
                onRemove: () => setSelectedItem(DEFAULT_SELECTED_ITEM),
            });
        }

        if (selectedType !== DEFAULT_SELECTED_TYPE) {
            chips.push({
                key: "type",
                label: selectedType === "insight" ? "AI insights only" : selectedType === "note" ? "Notes only" : selectedType === "reflection" ? "Reflections only" : "Highlights only",
                onRemove: () => setSelectedType(DEFAULT_SELECTED_TYPE),
            });
        }

        if (selectedColor !== DEFAULT_SELECTED_COLOR) {
            chips.push({
                key: "color",
                label: `${selectedColor[0].toUpperCase()}${selectedColor.slice(1)} highlights`,
                onRemove: () => setSelectedColor(DEFAULT_SELECTED_COLOR),
            });
        }

        if (sortBy !== DEFAULT_SORT) {
            chips.push({
                key: "sort",
                label: sortBy === "oldest" ? "Oldest first" : "Newest first",
                onRemove: () => setSortBy(DEFAULT_SORT),
            });
        }

        return chips;
    }, [searchQuery, selectedItem, selectedItemTitle, selectedType, selectedColor, sortBy]);
    const activeFilterCount = activeFilterChips.length;

    const filteredEntryCount = filteredHighlights.length + filteredReflections.length + insights.rows.length;
    const loadedEntryCount = (showHighlights ? highlights.length : 0) + (showReflections ? reflections.length : 0) + insights.rows.length;
    const resultLabel = `${filteredEntryCount} ${filteredEntryCount === 1 ? "result" : "results"}`;

    const notesChatScope = useMemo<NotesChatScope>(() => createNotesChatScope({
        version: 1,
        itemType: selectedType,
        ...(selectedItem !== DEFAULT_SELECTED_ITEM ? { contentItemId: selectedItem } : {}),
        ...(selectedColor !== "all" ? { color: selectedColor } : {}),
        ...(searchQuery.trim() ? { filterQuery: searchQuery.trim() } : {}),
    }, buildScopeSummary({ selectedItemTitle, selectedType, selectedColor, searchQuery })),
    [searchQuery, selectedColor, selectedItem, selectedItemTitle, selectedType]);

    const liveNotesParams = notesFilterParams(searchParams.toString(), {
        searchQuery, selectedItem, selectedType, selectedColor, sortBy,
    });
    if (notesContextId) liveNotesParams.set("notesContext", notesContextId);
    if (isAskOpen) liveNotesParams.set("ask", "1");
    else liveNotesParams.delete("ask");
    const liveNotesQuery = liveNotesParams.toString();
    const notesReturnTo = liveNotesQuery ? `${pathname}?${liveNotesQuery}` : pathname;
    const mobileReturnParams = new URLSearchParams(liveNotesParams);
    mobileReturnParams.delete("ask");
    const mobileReturnQuery = mobileReturnParams.toString();
    const mobileAskHref = `/ask?${new URLSearchParams({
        scope: "notes",
        ...(notesContextId ? { notesContext: notesContextId } : {}),
        returnTo: mobileReturnQuery ? `${pathname}?${mobileReturnQuery}` : pathname,
        notesScope: serializeNotesChatScope(notesChatScope),
    }).toString()}`;

    const prepareAskNavigation = () => {
        // Commit the same live filters for browser Back before leaving Notes.
        // Cancel the pending debounce so it cannot replace the Ask destination.
        if (searchDebounceRef.current !== null) {
            window.clearTimeout(searchDebounceRef.current);
            searchDebounceRef.current = null;
        }
        window.history.replaceState(window.history.state, "", `${notesReturnTo}${window.location.hash}`);
    };

    const hasDraftChanges = noteDraft.dirty && noteDraft.ready;

    const hasReflectionChanges = useMemo(() => {
        return Boolean(
            editingReflection
            && draftReflection.trim()
            && draftReflection.trim() !== editingReflection.reflection_text.trim()
        );
    }, [draftReflection, editingReflection]);

    const handleDelete = async (id: string) => {
        if (armedDeleteId !== id) {
            setArmedDeleteId(id);
            return;
        }

        try {
            await deleteHighlight.mutateAsync(id);
            setArmedDeleteId(null);
            toast.success("Highlight deleted");
        } catch (error: any) {
            toast.error(error.message || "Failed to delete highlight");
        }
    };

    const handleOpenEditor = (item: HighlightWithContent) => {
        setEditingHighlight(item);

    };

    const handleDeleteReflection = async (id: string) => {
        if (armedDeleteId !== id) {
            setArmedDeleteId(id);
            return;
        }

        try {
            await deleteReflection.mutateAsync(id);
            setArmedDeleteId(null);
            toast.success("Reflection deleted");
        } catch (error: any) {
            toast.error(error.message || "Failed to delete reflection");
        }
    };

    const handleOpenReflectionEditor = (item: ReflectionWithContent) => {
        setEditingReflection(item);
        setDraftReflection(item.reflection_text);
    };

    const handleCloseReflectionEditor = () => {
        if (!updateReflection.isPending) {
            setEditingReflection(null);
        }
    };

    const handleSaveReflectionEditor = async () => {
        if (!editingReflection || !hasReflectionChanges) {
            return;
        }

        try {
            await updateReflection.mutateAsync({
                id: editingReflection.id,
                reflection_text: draftReflection.trim(),
            });
            setEditingReflection(null);
            toast.success("Reflection updated");
        } catch (error: any) {
            toast.error(error.message || "Failed to update reflection");
        }
    };

    const handleCloseEditor = () => {
        if (updateHighlight.isPending) {
            return;
        }

        setEditingHighlight(null);
    };

    const handleSaveEditor = async () => {
        if (!editingHighlight || !hasDraftChanges) {
            return;
        }

        const trimmedNote = draftNote.trim();
        const hadNote = Boolean(editingHighlight.note_body?.trim());

        try {
            await updateHighlight.mutateAsync({
                id: editingHighlight.id,
                expected: noteDraft.expected, expected_user_id: noteDraft.owner,
                note_body: trimmedNote === "" ? null : trimmedNote,
                color: draftColor,
            });

            if (!hadNote && trimmedNote.length > 0) {
                captureAnalyticsEvent("note_created", {
                    content_id: editingHighlight.content_item_id,
                    highlight_id: editingHighlight.id,
                    note_length: trimmedNote.length,
                    route: "/notes",
                    user_state: "authenticated",
                });
            }

            noteDraft.discard();
            setEditingHighlight(null);

            if (trimmedNote === "") {
                toast.success(hadNote ? "Note removed" : "Highlight updated");
                return;
            }

            toast.success(hadNote ? "Note updated" : "Note added");
        } catch (error: any) {
            toast.error(error.message || "Failed to save note");
            if (!(error instanceof HighlightWaitError)) noteDraft.refresh();
        }
    };

    const toggleAskPanel = () => {
        if (!isNotesAskSidebarAvailable) {
            prepareAskNavigation();
            router.push(mobileAskHref);
            return;
        }

        const nextAskOpen = !isAskOpen;
        const params = new URLSearchParams(window.location.search);
        if (notesContextId) params.set("notesContext", notesContextId);

        if (nextAskOpen) {
            params.set("ask", "1");
        } else {
            params.delete("ask");
            shouldRestoreAskFocusRef.current = true;
        }

        const nextQuery = params.toString();
        // UI-only query state must be visible before the child registers its context.
        window.history.replaceState(null, "", nextQuery ? `${pathname}?${nextQuery}` : pathname);
        setIsAskOpen(nextAskOpen);
    };

    const clearAllControls = () => {
        setSearchQuery("");
        setSelectedItem(DEFAULT_SELECTED_ITEM);
        setSelectedType(DEFAULT_SELECTED_TYPE);
        setSelectedColor(DEFAULT_SELECTED_COLOR);
        setSortBy(DEFAULT_SORT);
        setIsMobileFiltersExpanded(false);
    };

    const updateSelectedItem = (value: string | "all") => {
        setSelectedItem(value);
    };

    const updateSortBy = (value: SortDirection) => {
        setSortBy(value);
    };

    const updateSelectedType = (value: ItemTypeFilter) => {
        setSelectedType(value);
        if (value === "insight") setIsAskOpen(false);
        if (value === "reflection" || value === "insight") {
            setSelectedColor(DEFAULT_SELECTED_COLOR);
        }
    };

    const updateSelectedColor = (value: ColorFilter) => {
        setSelectedColor(value);
    };

    return (
        <div className="min-h-screen bg-background font-sans text-foreground pb-8 lg:pb-24">
            <div className="mx-auto max-w-7xl px-5 py-4 sm:px-6 sm:py-12">
                {searchParams.get("restart") === "1" && <p role="status" className="mb-4 text-sm text-muted-foreground">This older chat link used a saved selection. Choose your filters and start a new question.</p>}
                <div className={cn(!isAskOpen && "mx-auto max-w-4xl")}>
                    <div className="mb-4 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex flex-col gap-1.5 sm:gap-3">
                            <h1 className="text-3xl font-bold text-foreground font-display tracking-tight leading-tight">
                                Notes
                            </h1>
                            <p className="text-sm text-muted-foreground max-w-2xl">
                                Find your notes, highlights, reflections and saved AI replies. Revisit a passage or continue a discussion.
                            </p>
                        </div>

                        {!insightsOnly && <button
                            ref={askToggleButtonRef}
                            type="button"
                            onClick={toggleAskPanel}
                            aria-pressed={isAskOpen}
                            className={cn(
                                "app-focus hidden items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors lg:inline-flex",
                                isAskOpen
                                    ? "app-choice"
                                    : "border-primary/20 bg-primary/10 text-primary hover:bg-primary/15"
                            )}
                        >
                            {isAskOpen ? <X className="size-4" /> : <BotMessageSquare className="size-4" />}
                            {isAskOpen ? "Close notes AI" : "Ask these notes"}
                        </button>}
                    </div>
                </div>

                <div className={cn(
                    "grid gap-6 lg:items-start",
                    isAskOpen && "lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_25rem]"
                )}>
                    <div className={cn("min-w-0", !isAskOpen && "lg:mx-auto lg:max-w-4xl lg:w-full")}>
                        <div className={cn(
                            "-mx-4 -mt-4 bg-background px-4 pt-4 pb-4 sm:pb-8 lg:hidden",
                            !focusInsight && "[@media(min-height:641px)]:sticky top-0 z-10",
                        )}>
                            <div className="rounded-2xl border border-white/10 bg-background/92 p-3 shadow-[0_18px_36px_-30px_rgba(0,0,0,0.7)] backdrop-blur-sm">
                                <div className="flex flex-col gap-2.5">
                                    <label className="relative">
                                        <SearchBox
                                            searchIconClassName="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                                            type="text"
                                            aria-label="Search notes, highlights, sources, sections"
                                            placeholder="Search notes"
                                            value={searchQuery}
                                            maxLength={160}
                                            onChange={(event) => setSearchQuery(event.target.value)}
                                            className="h-11 w-full rounded-xl border app-field bg-card/35 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground app-focus"
                                        />
                                    </label>

                                    <TypeFilterPills value={selectedType} onChange={updateSelectedType} />

                                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-full border border-white/10 bg-card/35 px-2.5 py-1 text-foreground/88">
                                                {resultLabel}
                                            </span>
                                            <span>from {loadedEntryCount} loaded {loadedEntryCount === 1 ? "entry" : "entries"}</span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {!insightsOnly && <button
                                                type="button"
                                                onClick={toggleAskPanel}
                                                aria-pressed={isAskOpen}
                                                className={cn(
                                                    "app-focus inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-1.5 font-medium transition-colors",
                                                    isAskOpen
                                                        ? "app-choice"
                                                        : "border-white/10 bg-card/35 text-foreground/85 hover:bg-card/50 hover:text-foreground"
                                                )}
                                            >
                                                {isAskOpen ? <X className="size-3.5" /> : <BotMessageSquare className="size-3.5" />}
                                                Ask
                                            </button>}

                                            <button
                                                type="button"
                                                onClick={() => setIsMobileFiltersExpanded((current) => !current)}
                                                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-card/35 px-3 py-1.5 font-medium text-foreground/85 transition-colors hover:bg-card/50 hover:text-foreground"
                                                aria-expanded={isMobileFiltersExpanded}
                                            >
                                                <SlidersHorizontal className="size-3.5" />
                                                Filters
                                                {activeFilterCount > 0 && (
                                                    <span className="rounded-full bg-primary/14 px-1.5 py-0.5 text-[0.65rem] text-primary">
                                                        {activeFilterCount}
                                                    </span>
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    {activeFilterChips.length > 0 && (
                                        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                            {activeFilterChips.map((chip) => (
                                                <button
                                                    key={chip.key}
                                                    type="button"
                                                    onClick={chip.onRemove}
                                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-card/35 px-2.5 py-1 text-xs text-foreground/88 transition-colors hover:bg-card/50 hover:text-foreground"
                                                >
                                                    <span className="max-w-[14rem] truncate">{chip.label}</span>
                                                    <X className="size-3.5 text-muted-foreground" />
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {isMobileFiltersExpanded && (
                                        <div className="flex flex-col gap-2.5 border-t app-divider pt-2.5">
                                            <label className="relative">
                                                <Filter className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                                <select
                                                    aria-label="Filter notes by content"
                                                    value={selectedItem}
                                                    onChange={(event) => updateSelectedItem(event.target.value)}
                                                    className="h-10 w-full appearance-none rounded-xl border app-field bg-card/35 pl-9 pr-10 text-sm text-foreground app-focus"
                                                >
                                                    <option value="all">All content</option>
                                                    {selectedItem !== DEFAULT_SELECTED_ITEM && !selectedItemTitle && (
                                                        <option value={selectedItem}>Selected content</option>
                                                    )}
                                                    {uniqueItems.map((item) => (
                                                        <option key={item.id} value={item.id}>
                                                            {item.title}
                                                        </option>
                                                    ))}
                                                </select>
                                                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                            </label>

                                            <label className="relative">
                                                <select
                                                    aria-label="Sort notes"
                                                    value={sortBy}
                                                    onChange={(event) => updateSortBy(event.target.value as SortDirection)}
                                                    className="h-10 w-full appearance-none rounded-xl border app-field bg-card/35 px-4 pr-10 text-sm text-foreground app-focus"
                                                >
                                                    <option value="newest">Newest first</option>
                                                    <option value="oldest">Oldest first</option>
                                                </select>
                                                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                            </label>

                                            {showHighlights && (
                                                <label className="relative">
                                                    <select
                                                        value={selectedColor}
                                                        onChange={(event) => updateSelectedColor(event.target.value as ColorFilter)}
                                                        aria-label="Filter highlights by color"
                                                        className="h-10 w-full appearance-none rounded-xl border app-field bg-card/35 px-4 pr-10 text-sm text-foreground app-focus"
                                                    >
                                                        {COLOR_FILTER_OPTIONS.map((option) => (
                                                            <option key={option.value} value={option.value}>
                                                                {option.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                                </label>
                                            )}

                                            {hasActiveControls && (
                                                <div className="flex items-center justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={clearAllControls}
                                                        className="rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:bg-card/50 hover:text-foreground"
                                                    >
                                                        Clear filters
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsMobileFiltersExpanded(false)}
                                                        className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            )}

                                            {!hasActiveControls && (
                                                <div className="flex justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsMobileFiltersExpanded(false)}
                                                        className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
                                                    >
                                                        Done
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className={cn(
                            "-mx-4 -mt-4 hidden bg-background px-4 pt-4 pb-8 lg:block",
                            !focusInsight && "[@media(min-height:501px)]:sticky top-0 z-10",
                        )}>
                            <div className={cn(
                                "rounded-2xl border border-white/10 bg-background/90 backdrop-blur-sm transition-all duration-200",
                                isFilterBarCompact
                                    ? "p-3 shadow-[0_18px_36px_-30px_rgba(0,0,0,0.7)]"
                                    : "p-4"
                            )}>
                                <div className={cn("flex flex-col transition-all duration-200", isFilterBarCompact ? "gap-2.5" : "gap-3")}>
                                <label className="relative">
                                    <SearchBox
                                        searchIconClassName="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                                        type="text"
                                        aria-label="Search notes, highlights, sources, sections"
                                        placeholder="Search notes, highlights, sources, sections"
                                        value={searchQuery}
                                        maxLength={160}
                                        onChange={(event) => setSearchQuery(event.target.value)}
                                        className={cn(
                                            "w-full rounded-xl border app-field bg-card/35 pl-9 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-all duration-200 app-focus",
                                            isFilterBarCompact ? "h-10" : "h-11"
                                        )}
                                    />
                                </label>

                                <TypeFilterPills value={selectedType} onChange={updateSelectedType} />

                                <div className={cn(
                                    "grid sm:grid-cols-2 transition-all duration-200",
                                    isFilterBarCompact ? "gap-2.5" : "gap-3",
                                    !showHighlights
                                        ? (isAskOpen ? "xl:grid-cols-2" : "lg:grid-cols-2")
                                        : (isAskOpen ? "xl:grid-cols-3" : "lg:grid-cols-3")
                                )}>
                                    <label className="relative">
                                        <Filter className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                        <select
                                            aria-label="Filter notes by content"
                                            value={selectedItem}
                                            onChange={(event) => setSelectedItem(event.target.value)}
                                            className={cn(
                                                "w-full appearance-none rounded-xl border app-field bg-card/35 pl-9 pr-10 text-sm text-foreground transition-all duration-200 app-focus",
                                                isFilterBarCompact ? "h-9" : "h-10"
                                            )}
                                        >
                                            <option value="all">All content</option>
                                            {selectedItem !== DEFAULT_SELECTED_ITEM && !selectedItemTitle && (
                                                <option value={selectedItem}>Selected content</option>
                                            )}
                                            {uniqueItems.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.title}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                    </label>

                                    <label className="relative">
                                        <select
                                            aria-label="Sort notes"
                                            value={sortBy}
                                            onChange={(event) => setSortBy(event.target.value as SortDirection)}
                                            className={cn(
                                                "w-full appearance-none rounded-xl border app-field bg-card/35 px-4 pr-10 text-sm text-foreground transition-all duration-200 app-focus",
                                                isFilterBarCompact ? "h-9" : "h-10"
                                            )}
                                        >
                                            <option value="newest">Newest first</option>
                                            <option value="oldest">Oldest first</option>
                                        </select>
                                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                    </label>

                                    {showHighlights && (
                                        <label className="relative">
                                            <select
                                                value={selectedColor}
                                                onChange={(event) => setSelectedColor(event.target.value as ColorFilter)}
                                                aria-label="Filter highlights by color"
                                                className={cn(
                                                    "w-full appearance-none rounded-xl border app-field bg-card/35 px-4 pr-10 text-sm text-foreground transition-all duration-200 app-focus",
                                                    isFilterBarCompact ? "h-9" : "h-10"
                                                )}
                                            >
                                                {COLOR_FILTER_OPTIONS.map((option) => (
                                                    <option key={option.value} value={option.value}>
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                        </label>
                                    )}
                                </div>

                                <div className={cn(
                                    "flex flex-col border-t app-divider transition-all duration-200",
                                    isFilterBarCompact ? "gap-2 pt-2.5" : "gap-3 pt-3"
                                )}>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-full border border-white/10 bg-card/35 px-2.5 py-1 text-foreground/88">
                                                {resultLabel}
                                            </span>
                                            <span>from {loadedEntryCount} loaded {loadedEntryCount === 1 ? "entry" : "entries"}</span>
                                        </div>

                                        {hasActiveControls && (
                                            <button
                                                type="button"
                                                onClick={clearAllControls}
                                                className="rounded-full border border-white/10 px-3 py-1 font-medium text-foreground/80 transition-colors hover:bg-card/50 hover:text-foreground"
                                            >
                                                Clear filters
                                            </button>
                                        )}
                                    </div>

                                    {activeFilterChips.length > 0 && (
                                        <div className={cn(
                                            "flex gap-2",
                                            isFilterBarCompact
                                                ? "overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                                                : "flex-wrap"
                                        )}>
                                            {activeFilterChips.map((chip) => (
                                                <button
                                                    key={chip.key}
                                                    type="button"
                                                    onClick={chip.onRemove}
                                                    className={cn(
                                                        "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-card/35 text-xs text-foreground/88 transition-colors hover:bg-card/50 hover:text-foreground",
                                                        isFilterBarCompact ? "shrink-0 px-2.5 py-1" : "px-3 py-1.5"
                                                    )}
                                                >
                                                    <span className="max-w-[16rem] truncate">{chip.label}</span>
                                                    <X className="size-3.5 text-muted-foreground" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        </div>

                        {showInsights && <div className="space-y-3">
                            {focusInsight && <Link className="app-focus inline-flex min-h-11 items-center text-sm text-selection-ink" href="/notes?type=insight">View all AI insights</Link>}
                            {insightsOnly && <p className="text-xs text-muted-foreground">Saved AI replies are excluded from Ask These Notes.</p>}
                            {insights.rows.length > 0 && <section className="space-y-3" aria-label="Saved AI insights">
                                {selectedType === "all" && <h2 className="text-lg font-semibold">AI insights</h2>}
                                {insights.rows.map(item => <InsightCard key={item.id} item={item} account={user?.id ?? ""}/>)}
                            </section>}
                            <InsightPaging page={insights}/>
                        </div>}
                        {notesLoading && !retryingNotes ? (
                            <div role="status" aria-label="Loading notes" className="space-y-3">
                                {[1, 2, 3].map((item) => (
                                    <div key={item} className="h-28 rounded-2xl bg-card/40 animate-pulse" />
                                ))}
                            </div>
                        ) : highlightsFailed || reflectionsFailed || retryingNotes ? (
                            <div className="rounded-2xl border border-white/10 bg-card/20 px-6 py-16 text-center text-muted-foreground">
                                <p>
                                    {(reflectionsFailed || reflectionsRetrying) && !(highlightsFailed || highlightsRetrying)
                                        ? "Couldn’t load reflections. Your filters are still applied."
                                        : "Failed to load notes. Your filters are still applied."}
                                </p>
                                <button
                                    type="button"
                                    disabled={retryingNotes}
                                    onClick={() => {
                                        if (highlightsFailed) void retryHighlights({ cancelRefetch: false });
                                        if (reflectionsFailed) void retryReflections({ cancelRefetch: false });
                                    }}
                                    className="mt-4 inline-flex min-h-11 rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-foreground/85 transition-colors hover:bg-card/50 hover:text-foreground disabled:opacity-60"
                                >
                                    {retryingNotes ? "Retrying…" : "Try again"}
                                </button>
                            </div>
                        ) : reflectionSearchUnavailable ? (
                            <div className="rounded-2xl border border-white/10 bg-card/20 px-6 py-16 text-center text-muted-foreground">
                                <h3 className="text-lg font-medium text-foreground">Reflection search is not available yet</h3>
                                <p className="mx-auto mt-2 max-w-md">Highlights and notes are searched across your library. Reflections are kept outside this focused delivery.</p>
                            </div>
                        ) : filteredEntryCount === 0 && (insights.loading || insights.failed) ? null : filteredEntryCount === 0 ? (
                            <div className="rounded-2xl border border-dashed border-white/10 bg-card/20 px-6 py-16 text-center text-muted-foreground">
                                <BookOpen className="size-12 mx-auto mb-4 opacity-25" />
                                <h3 className="mb-2 text-lg font-medium text-foreground">{insightsOnly ? "No AI insights found" : "No notes found"}</h3>
                                <p className="mx-auto max-w-md">
                                    {focusInsight ? "This saved reply is no longer available."
                                        : insightsOnly && !debouncedSearchQuery && selectedItem === "all"
                                        ? "Choose Save to Notes below an AI reply to keep it here."
                                        : hasFilters ? "No saved ideas match your current filters."
                                        : "You have not saved any notes, highlights, reflections or AI insights yet. Start reading and capture what matters."}
                                </p>
                                {hasActiveControls && (
                                    <button
                                        type="button"
                                        onClick={clearAllControls}
                                        className="mt-5 inline-flex rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-foreground/85 transition-colors hover:bg-card/50 hover:text-foreground"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                            {filteredReflections.length > 0 && (
                                <section className="mb-6">
                                    {selectedType === "all" && (
                                        <h2 className="mb-3 text-sm font-semibold text-foreground">Reflections</h2>
                                    )}
                                    <div className="space-y-3">
                                        {filteredReflections.map((item) => (
                                            <ReflectionListItem
                                                key={item.id}
                                                item={item}
                                                deletePending={deleteReflection.isPending}
                                                isDeleteArmed={armedDeleteId === item.id}
                                                onEdit={handleOpenReflectionEditor}
                                                onDelete={(id) => {
                                                    void handleDeleteReflection(id);
                                                }}
                                            />
                                        ))}
                                    </div>
                                </section>
                            )}
                            {filteredHighlights.length > 0 && (
                            <div ref={listContainerRef}>
                                {shouldVirtualize ? (
                                    <div
                                        className="relative"
                                        style={{ height: virtualMetrics.totalHeight }}
                                    >
                                        {filteredHighlights
                                            .slice(virtualRange.start, virtualRange.end + 1)
                                            .map((item, visibleIndex) => {
                                                const index = virtualRange.start + visibleIndex;

                                                return (
                                                    <HighlightListItem
                                                key={item.id}
                                                item={item}
                                                deletePending={deleteHighlight.isPending}
                                                isDeleteArmed={armedDeleteId === item.id}
                                                inlineActions={inlineActions}
                                                onCancelDelete={() => setArmedDeleteId(null)}
                                                onEdit={handleOpenEditor}
                                                onDelete={(id) => {
                                                    void handleDelete(id);
                                                }}
                                                onHeightChange={(height) => {
                                                    setItemHeights((current) => (
                                                                current[index] === height
                                                                    ? current
                                                                    : { ...current, [index]: height }
                                                            ));
                                                        }}
                                                        style={{
                                                            top: virtualMetrics.offsets[index],
                                                        }}
                                                    />
                                                );
                                            })}
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {filteredHighlights.map((item) => (
                                            <HighlightListItem
                                                key={item.id}
                                                item={item}
                                                deletePending={deleteHighlight.isPending}
                                                isDeleteArmed={armedDeleteId === item.id}
                                                inlineActions={inlineActions}
                                                onCancelDelete={() => setArmedDeleteId(null)}
                                                onEdit={handleOpenEditor}
                                                onDelete={(id) => {
                                                    void handleDelete(id);
                                                }}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                            )}
                            </>
                        )}
                        {hasNextPage && showHighlights && (
                            <div className="mt-6 flex justify-center">
                                <button
                                    type="button"
                                    onClick={() => fetchNextPage()}
                                    disabled={isFetchingNextPage}
                                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-card/40 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-card/60 disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                    {isFetchingNextPage ? <Loader2 className="size-4 animate-spin" /> : <Highlighter className="size-4" />}
                                    {isFetchingNextPage ? "Loading more" : "Load more notes"}
                                </button>
                            </div>
                        )}
                    </div>

                    {isAskOpen && !insightsOnly && (
                        <aside className="hidden lg:block lg:self-start">
                            <div className="sticky top-6">
                                <NotesAskPanel
                                    key={notesContextId === registeredNotesContext ? "current" : notesContextId ?? "current"}
                                    currentScope={notesChatScope}
                                    returnTo={notesReturnTo}
                                    contextId={notesContextId}
                                    onContextReady={(id) => {
                                        if (id === notesContextId) return;
                                        // Giving the current instance its own URL identity must not remount it.
                                        if (notesContextId === null) setRegisteredNotesContext(id);
                                        // Register the recovery context with the same live query,
                                        // rather than letting its URL write restore a delayed query.
                                        if (searchDebounceRef.current !== null) window.clearTimeout(searchDebounceRef.current);
                                        setDebouncedSearchQuery(searchQuery);
                                        setNotesContextId(id);
                                    }}
                                    onBeforeFullScreenNavigation={prepareAskNavigation}
                                    onClose={toggleAskPanel}
                                    variant="sidebar"
                                />
                            </div>
                        </aside>
                    )}
                </div>
            </div>

            <NoteEditorOverlay
                item={noteDraft.ownsTarget ? editingHighlight : null}
                draftNote={draftNote}
                draftColor={draftColor}
                canSave={hasDraftChanges}
                isSaving={updateHighlight.isPending}
                onClose={handleCloseEditor}
                onCancel={() => { if (!updateHighlight.isPending) { noteDraft.discard(); handleCloseEditor(); } }}
                draftStatus={<NoteDraftStatus draft={noteDraft} />}
                draftReadOnly={noteDraft.checking || noteDraft.conflict}
                onDraftNoteChange={setDraftNote}
                onDraftColorChange={setDraftColor}
                onClearDraft={() => setDraftNote("")}
                onSave={() => {
                    void handleSaveEditor();
                }}
            />
            <ReflectionEditorOverlay
                item={editingReflection}
                draftReflection={draftReflection}
                canSave={hasReflectionChanges}
                isSaving={updateReflection.isPending}
                onClose={handleCloseReflectionEditor}
                onDraftChange={setDraftReflection}
                onSave={() => {
                    void handleSaveReflectionEditor();
                }}
            />
        </div>
    );
}
