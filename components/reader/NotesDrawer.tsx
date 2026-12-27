"use client";

import { useAuthSessionIdentity } from "@/hooks/useAuthUser";
import { useInsights } from "@/hooks/useInsights";
import { InsightCard, InsightPaging } from "@/components/ai/InsightCards";
import { useNoteDraft } from "@/hooks/useNoteDraft";
import { NoteDraftStatus } from "@/components/reader/NoteDraftStatus";
import { ReaderHeaderSlot } from "@/components/ui/ReaderHeaderSlot";
import { MobileNotesButton, NotesPositionControl, useNotesPosition } from "./MobileNotesButton";
import { useContext, useState, useEffect, useMemo, useCallback, useRef, type TransitionEvent as ReactTransitionEvent } from "react";
import { createPortal } from "react-dom";
import { StickyNote, AlertCircle, Trash2, X, MessageSquareQuote, ArrowUpRight, Edit3, Ellipsis, ArrowLeft } from "lucide-react";
import { useDeleteHighlight, useUpdateHighlight, type HighlightWithContent } from "@/hooks/useHighlights";
import { rememberHighlightColor } from "./highlight-preference";
import { cn } from "@/lib/utils";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { toast } from "sonner";
import { HIGHLIGHT_COLOR_CLASSES, normalizeHighlightColor } from "@/lib/highlight-utils";
import { MobileNoteComposer, type MobileNoteComposerContext } from "./MobileNoteComposer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface NotesDrawerProps {
    contentTitle?: string;
    contentId?: string;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    highlights: HighlightWithContent[];
    isLoading: boolean;
    hasError: boolean;
    sections: Array<{
        id: string;
        title: string;
    }>;
    activeHighlightId?: string | null;
    isAudioMiniPlayerVisible?: boolean;
    onHighlightJump: (highlightId: string) => void | Promise<void | boolean>;
}

export function NotesDrawer({
    contentTitle, contentId,
    isOpen,
    onOpenChange,
    highlights,
    isLoading,
    hasError,
    sections,
    activeHighlightId = null,
    isAudioMiniPlayerVisible = false,
    onHighlightJump,
}: NotesDrawerProps) {
    const { user, sessionEpoch } = useAuthSessionIdentity();
    const insights = useInsights(contentId ? user?.id : undefined, { content: contentId, view: isOpen ? undefined : "count" }, sessionEpoch, "editable");
    const totalSaved = (highlights?.length ?? 0) + insights.count;
    const [mounted, setMounted] = useState(false);
    const drawerPanelRef = useRef<HTMLDivElement>(null);
    const openerButtonRef = useRef<HTMLButtonElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const activeRowScrollTimeoutRef = useRef<number | null>(null);
    const deleteHighlight = useDeleteHighlight();
    const updateHighlight = useUpdateHighlight();
    const readerSlot = useContext(ReaderHeaderSlot);
    const desktopChrome = useMediaQuery(VIEWPORT_QUERIES.appDesktopChrome);
    const header = desktopChrome ? null : readerSlot;
    const { position, choose } = useNotesPosition();
    const menu = useRef<HTMLDivElement>(null);
    const [menuId, setMenuId] = useState<string | null>(null);
    const [returnId, setReturnId] = useState<string | null>(null);
    const jumpRequest = useRef(0);
    const returnButton = useRef<HTMLButtonElement>(null);
    const prefersReducedMotion = usePrefersReducedMotion();
    const [editingHighlight, setEditingHighlight] = useState<HighlightWithContent | null>(null);
    const noteDraft = useNoteDraft(editingHighlight);
    const { note: draftNote, color: draftColor, setNote: setDraftNote, setColor: setDraftColor } = noteDraft;
    const sectionTitleMap = useMemo(
        () => new Map(sections.map((section, index) => [section.id, { title: section.title, number: String(index + 1).padStart(2, "0") }])),
        [sections]
    );

    const hasDraftChanges = noteDraft.dirty && noteDraft.ready;

    const composerContext = useMemo<MobileNoteComposerContext | null>(() => {
        if (!editingHighlight) {
            return null;
        }

        return {
            title: editingHighlight.content_item?.title || "Saved passage",
            sectionTitle: editingHighlight.segment?.title?.trim() || "Saved highlight",
            highlightedText: editingHighlight.highlighted_text,
            existingNoteBody: editingHighlight.note_body,
        };
    }, [editingHighlight]);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (!menuId) return;
        const dismiss = (event: Event) => {
            if (!menu.current?.contains(event.target as Node)) setMenuId(null);
        };
        document.addEventListener("pointerdown", dismiss);
        document.addEventListener("focusin", dismiss);
        return () => {
            document.removeEventListener("pointerdown", dismiss);
            document.removeEventListener("focusin", dismiss);
        };
    }, [menuId]);

    useOverlayInteractions({
        enabled: isOpen && editingHighlight === null,
        containerRef: drawerPanelRef,
        initialFocusRef: closeButtonRef,
        restoreFocusRef: openerButtonRef,
        onEscape: () => {
            if (!menuId) return onOpenChange(false);
            menu.current?.querySelector("button")?.focus();
            setMenuId(null);
        },
        scrollLock: true,
    });

    useEffect(() => {
        if (isOpen) {
            jumpRequest.current++;
            setReturnId(null);
        } else {
            setMenuId(null);
            setEditingHighlight(null);
        }
    }, [isOpen]);

    useEffect(() => {
        if (!returnId) return;
        const timeout = window.setTimeout(() => {
            if (document.activeElement !== returnButton.current) setReturnId(null);
        }, 8000);
        return () => window.clearTimeout(timeout);
    }, [returnId]);

    const scrollActiveHighlightIntoView = useCallback(() => {
        if (!activeHighlightId) {
            return;
        }

        const row = drawerPanelRef.current?.querySelector<HTMLElement>(
            `[data-highlight-id="${activeHighlightId}"]`
        );
        row?.scrollIntoView?.({
            block: "center",
            behavior: prefersReducedMotion ? "auto" : "smooth",
        });
    }, [activeHighlightId, prefersReducedMotion]);

    useEffect(() => {
        if (!isOpen || !activeHighlightId) {
            return;
        }

        if (activeRowScrollTimeoutRef.current !== null) {
            window.clearTimeout(activeRowScrollTimeoutRef.current);
        }

        activeRowScrollTimeoutRef.current = window.setTimeout(() => {
            activeRowScrollTimeoutRef.current = null;
            scrollActiveHighlightIntoView();
        }, 550);

        return () => {
            if (activeRowScrollTimeoutRef.current !== null) {
                window.clearTimeout(activeRowScrollTimeoutRef.current);
                activeRowScrollTimeoutRef.current = null;
            }
        };
    }, [activeHighlightId, isOpen, scrollActiveHighlightIntoView]);

    const handlePanelTransitionEnd = (event: ReactTransitionEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget || !isOpen) {
            return;
        }

        if (activeRowScrollTimeoutRef.current !== null) {
            window.clearTimeout(activeRowScrollTimeoutRef.current);
            activeRowScrollTimeoutRef.current = null;
        }

        scrollActiveHighlightIntoView();
    };

    const handleDelete = async (id: string) => {
        try {
            await deleteHighlight.mutateAsync(id);
            toast.success("Highlight deleted");
        } catch (error: any) {
            toast.error(error.message || "Failed to delete highlight");
        }
    };

    const handleJump = async (highlightId: string) => {
        const request = ++jumpRequest.current;
        onOpenChange(false);
        const located = await onHighlightJump(highlightId);
        if (jumpRequest.current !== request) return;
        if (located === false) {
            toast.error("Could not locate the saved passage. Your note is still available.");
            return;
        }
        setReturnId(highlightId);
    };

    const handleOpenComposer = (item: HighlightWithContent) => {
        setMenuId(null);
        setEditingHighlight(item);
    };

    const handleCloseComposer = () => {
        if (updateHighlight.isPending) {
            return;
        }

        setEditingHighlight(null);
    };

    const handleSaveComposer = async () => {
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
                    route: "NotesDrawer",
                    user_state: "authenticated",
                });
            }

            if (draftColor !== noteDraft.expected?.color) rememberHighlightColor(draftColor, noteDraft.owner);
            noteDraft.discard();
            setEditingHighlight(null);

            if (trimmedNote === "") {
                toast.success(hadNote ? "Note removed" : "Highlight updated");
                return;
            }

            toast.success(hadNote ? "Note updated" : "Note added", { position: "top-center" });
        } catch (error: any) {
            toast.error(error.message || "Failed to save note");
            noteDraft.refresh();
        }
    };

    if (!mounted) return null;

    // On desktop the reader has a 45rem text column beside the 4rem sidebar.
    // Fit the return action in the right gutter, including at the 64rem breakpoint.
    const backToNotes = returnId && !isOpen && highlights.some(item => item.id === returnId) && (
        <button type="button" ref={returnButton} data-back-to-notes=""
            className={cn(
                "app-focus inline-flex min-h-11 items-center justify-center gap-1 rounded-full text-xs font-medium text-selection-ink",
                header
                    ? "order-first whitespace-nowrap px-1 sm:px-3 sm:text-sm"
                    : "fixed right-2 top-20 z-[46] max-w-[calc(50vw-25rem)] border border-border bg-card px-1 shadow-lg xl:right-6 xl:gap-2 xl:px-4 xl:text-sm"
            )}
            onBlur={() => setReturnId(null)}
            onClick={() => onOpenChange(true)}>
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" /> Back to notes
        </button>
    );

    const opener = (
        <button
            ref={openerButtonRef}
            onClick={() => onOpenChange(true)}
            aria-label="Open notes drawer"
            aria-expanded={isOpen}
            className={cn(
                "notes-drawer-motion-opener app-focus relative flex items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground transition-all duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                header
                    ? "size-11"
                    : "min-h-12 min-w-12 p-3 shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-xl sm:px-4 sm:py-3"
            )}
        >
            <StickyNote className="size-5 shrink-0" />
            {!header && <span className="hidden sm:inline">Notes</span>}
            {totalSaved > 0 && (
                <span className={cn(
                    "absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground shadow-sm",
                    !header && "sm:static sm:ml-1"
                )}>
                    {header && totalSaved > 99 ? "99+" : totalSaved}
                </span>
            )}
        </button>
    );

    return createPortal(
        <>
            {header && position !== "header" ? (
                <MobileNotesButton
                    position={position}
                    choose={choose}
                    openerRef={openerButtonRef}
                    count={totalSaved}
                    isOpen={isOpen}
                    onOpen={() => onOpenChange(true)}
                    audioDocked={isAudioMiniPlayerVisible}
                />
            ) : header ? createPortal(opener, header) : (
                <div
                    className={cn(
                        "app-shell notes-drawer-motion-anchor fixed right-4 flex flex-col items-end gap-2 transition-[bottom] duration-300 motion-reduce:transition-none sm:right-6",
                        OVERLAY_LAYER_CLASS.shell,
                        isAudioMiniPlayerVisible
                            ? "bottom-[calc(8.5rem+var(--safe-area-bottom))] sm:bottom-24"
                            : "bottom-[calc(2rem+var(--safe-area-bottom))] sm:bottom-6"
                    )}
                >
                    {opener}
                </div>
            )}

            {backToNotes && (header ? createPortal(backToNotes, header) : backToNotes)}

            {/* Backdrop */}
            <div
                className={cn(
                    "notes-drawer-motion-backdrop fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 motion-reduce:transition-none",
                    OVERLAY_LAYER_CLASS.drawer,
                    isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                )}
                onClick={() => onOpenChange(false)}
            />

            {/* Slide-out Drawer */}
            <div
                ref={drawerPanelRef}
                data-testid="reader-notes-drawer"
                data-state={isOpen ? "open" : "closed"}
                role="dialog"
                aria-modal="true"
                aria-labelledby="reader-notes-drawer-title"
                aria-hidden={!isOpen}
                inert={!isOpen}
                tabIndex={-1}
                onTransitionEnd={handlePanelTransitionEnd}
                className={cn(
                    "app-shell notes-drawer-motion-panel fixed top-0 right-0 bottom-0 flex w-full max-w-sm flex-col border-l app-divider bg-background shadow-2xl transition-transform duration-500 ease-spring motion-reduce:transition-none sm:max-w-md",
                    OVERLAY_LAYER_CLASS.drawer,
                    isOpen ? "translate-x-0" : "translate-x-full"
                )}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b app-divider bg-card/30">
                    <h2 id="reader-notes-drawer-title" className="text-lg font-bold flex items-center gap-2">
                        <MessageSquareQuote className="size-5 text-selection-ink" />
                        Highlights & Notes
                    </h2>
                    <button
                        ref={closeButtonRef}
                        onClick={() => onOpenChange(false)}
                        className="-mr-2 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:size-9"
                        aria-label="Close notes drawer"
                    >
                        <X className="size-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 scrollbar-thin">
                    {insights.rows.length > 0 && <section className="mb-4 space-y-3" aria-label="Saved AI insights">
                        {insights.rows.map(item => <InsightCard key={item.id} item={item} account={user?.id ?? ""} onNavigate={() => onOpenChange(false)}/>)}
                    </section>}
                    <InsightPaging page={insights}/>
                    {isLoading ? (
                        <div className="flex flex-col gap-4 animate-pulse">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="app-skeleton h-20 rounded-xl bg-secondary/40" />
                            ))}
                        </div>
                    ) : hasError ? (
                        <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground gap-3">
                            <AlertCircle className="size-8 text-destructive/50" />
                            <p>Failed to load notes.</p>
                        </div>
                    ) : !highlights?.length && (insights.loading || insights.rows.length || insights.failed) ? null : !highlights?.length ? (
                        <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground gap-3">
                            <MessageSquareQuote className="size-12 text-muted-foreground/30" />
                            <p className="max-w-[200px]">
                                No highlights yet. Select any text while reading to save it here.
                            </p>
                        </div>
                    ) : (
                        <div className="flex flex-col">
                            <div className="mb-1 flex items-baseline justify-between gap-3">
                                <h3 className="min-w-0 truncate font-serif text-lg font-semibold">{contentTitle || highlights[0]?.content_item?.title}</h3>
                                <span className="shrink-0 text-xs text-muted-foreground">{totalSaved} saved</span>
                            </div>
                            {highlights.map(item => {
                                const color = normalizeHighlightColor(item.color);
                                const noteText = item.note_body?.trim() || null;
                                const section = item.segment_id ? sectionTitleMap.get(item.segment_id) : undefined;
                                const sectionTitle = section?.title || "Saved passage";
                                const itemLabel = noteText ? "Note" : "Highlight";
                                const isActive = activeHighlightId === item.id;
                                const expanded = menuId === item.id;
                                return (
                                    <article key={item.id} className="relative border-b app-divider py-3 last:border-0">
                                        <div className="flex items-center justify-between gap-2 text-[0.81rem] font-medium text-muted-foreground">
                                            <span className="min-w-0 wrap-anywhere">
                                                {section && <span>{section.number} / </span>}
                                                <span>{sectionTitle}</span>
                                            </span>
                                            <div ref={expanded ? menu : null}>
                                                <button type="button" className="app-focus grid size-11 place-items-center rounded-full hover:bg-secondary"
                                                    aria-expanded={expanded} aria-label={`More options for ${sectionTitle}`}
                                                    onClick={() => setMenuId(expanded ? null : item.id)}>
                                                    <Ellipsis className="size-5" />
                                                </button>
                                                {expanded && (
                                                    <div className="absolute right-0 top-14 z-10 rounded-xl border border-border bg-popover p-2 shadow-xl">
                                                        {item.created_at && <p className="px-2 py-1 text-xs">Saved {new Date(item.created_at).toLocaleDateString()}</p>}
                                                        <button type="button" className="app-focus flex min-h-11 items-center gap-2 rounded-lg px-2 text-red-400 hover:bg-secondary"
                                                            disabled={deleteHighlight.isPending}
                                                            onClick={() => { setMenuId(null); void handleDelete(item.id); }}
                                                            aria-label={`Delete ${itemLabel.toLowerCase()} from ${sectionTitle}`}>
                                                            <Trash2 className="size-4" /> {noteText ? "Delete note and highlight" : "Delete highlight"}
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <button type="button" data-highlight-id={item.id} data-highlight-row="true"
                                            data-active={isActive} onClick={() => handleJump(item.id)}
                                            aria-label={`${itemLabel} ${sectionTitle}`}
                                            className={cn("app-focus ph-no-capture w-full rounded-lg py-1 text-left wrap-anywhere hover:bg-secondary/40", isActive && "bg-card/50")}>
                                            <span className="relative block pl-4">
                                                <span data-highlight-rail="true" aria-hidden="true"
                                                    className={cn("absolute inset-y-0 left-0 w-[3px] rounded-full", HIGHLIGHT_COLOR_CLASSES[color].swatch)} />
                                                <span data-highlight-quote="true" className="block font-serif text-base leading-relaxed">{item.highlighted_text}</span>
                                            </span>
                                            {noteText && <>
                                                <span className="mt-3 flex items-center gap-2 text-[0.81rem] font-semibold text-selection-ink">
                                                    <StickyNote className="size-3.5" /> Your note
                                                </span>
                                                <span className="mt-1 block whitespace-pre-wrap text-sm leading-relaxed">{noteText}</span>
                                            </>}
                                        </button>
                                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-sm">
                                            <button type="button" onClick={() => handleJump(item.id)}
                                                className="app-focus inline-flex min-h-11 items-center gap-1 rounded-md font-semibold text-selection-ink hover:underline"
                                                aria-label={`Open passage in ${sectionTitle}`}>
                                                Open passage <ArrowUpRight className="size-4" />
                                            </button>
                                            <button type="button" onClick={() => handleOpenComposer(item)}
                                                className="app-focus inline-flex min-h-11 items-center gap-2 rounded-md hover:underline"
                                                aria-label={noteText ? `Edit note for ${sectionTitle}` : `Add note for ${sectionTitle}`}>
                                                <Edit3 className="size-4 text-muted-foreground" />
                                                {noteText ? "Edit note" : "Add note"}
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </div>

                {header && <NotesPositionControl position={position} choose={choose} />}

                <MobileNoteComposer
                    context={composerContext}
                    isOpen={Boolean(editingHighlight && noteDraft.ownsTarget)}
                    noteValue={draftNote}
                    colorValue={draftColor}
                    canSave={hasDraftChanges}
                    isSaving={updateHighlight.isPending}
                    onClose={handleCloseComposer}
                    onCancel={() => { if (!updateHighlight.isPending) { noteDraft.discard(); handleCloseComposer(); } }}
                    draftStatus={<NoteDraftStatus draft={noteDraft} compact />}
                    draftReadOnly={noteDraft.checking || noteDraft.conflict}
                    onNoteChange={setDraftNote}
                    onColorChange={setDraftColor}
                    onClear={() => setDraftNote("")}
                    onSave={() => {
                        void handleSaveComposer();
                    }}
                />
            </div>
        </>,
        document.body
    );
}
