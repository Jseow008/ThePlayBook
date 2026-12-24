"use client";

import { useNoteDraft } from "@/hooks/useNoteDraft";
import { NoteDraftStatus } from "@/components/reader/NoteDraftStatus";
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import {
    HighlightConflictError,
    loadHighlightForUpdate,
    useCreateHighlight,
    useUpdateHighlight,
} from "@/hooks/useHighlights";
import type { ReaderTheme } from "@/hooks/useReaderSettings";
import { toast } from "sonner";
import { MobileNoteComposer, type MobileNoteComposerContext } from "./MobileNoteComposer";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { passageRect, useReaderSelection, type SelectionInfo } from "./useReaderSelection";
import { ReaderSelectionActions, type AskPassage } from "./ReaderSelectionActions";
import { MobileSelectionActions } from "./MobileSelectionActions";
import { preferredHighlightColor, rememberHighlightColor } from "./highlight-preference";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";
import type { HighlightColor } from "@/lib/highlight-utils";

interface TextSelectionToolbarProps {
    dismissRef?: Ref<() => void>;
    onSelecting?: (active: boolean) => void;
    onPassageSelected?: () => void;
    onAsk?: AskPassage;
    contentRevision?: string | null;
    contentItemId: string;
    mobile?: boolean;
    readerTheme?: ReaderTheme;
    contentTitle?: string;
    sections?: Array<{
        id: string;
        title: string;
    }>;
}

export function TextSelectionToolbar({
    dismissRef,
    onSelecting,
    onPassageSelected,
    contentRevision,
    contentItemId,
    contentTitle = "",
    mobile: narrow = false,
    readerTheme = "dark",
    sections,
    onAsk,
}: TextSelectionToolbarProps) {
    const landscapePhone = useMediaQuery("(max-width: 1023px) and (max-height: 500px)");
    const mobile = narrow || landscapePhone;
    const [isComposerOpen, setIsComposerOpen] = useState(false);
    const createHighlight = useCreateHighlight();
    const updateHighlight = useUpdateHighlight();
    const [savedId, setSavedId] = useState<string | null>(null);
    const [savedColor, setSavedColor] = useState<HighlightColor>("yellow");
    const { selection: selectionInfo, clear } = useReaderSelection(
        isComposerOpen || createHighlight.isPending || !!savedId, onSelecting, onPassageSelected
    );
    const noteDraft = useNoteDraft(!isComposerOpen || !selectionInfo ? null : savedId ? {
        id: savedId, note_body: null, color: savedColor, updated_at: null,
    } : {
        id: `new:${contentItemId}:${selectionInfo.segmentId}:${selectionInfo.anchorStart}:${selectionInfo.anchorEnd}:${selectionInfo.text}`,
        isNew: true, note_body: null, color: savedColor, updated_at: null,
    });
    const { note: draftNote, color: draftColor, setNote: setDraftNote, setColor: setDraftColor } = noteDraft;

    const toolbar = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const element = toolbar.current;
        if (!element || !selectionInfo) return;
        const position = () => {
            const { width, height } = element.getBoundingClientRect();
            const rect = passageRect(selectionInfo, savedId);
            const above = rect.top >= height + 82;
            const bottom = document.querySelector(".reader-audio-mini-dock")?.getBoundingClientRect().top || window.innerHeight;
            const top = above ? rect.top - height - 10 : Math.max(72, Math.min(rect.bottom + 10, bottom - height - 10));
            const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left + (rect.width - width) / 2));
            element.style.top = `${window.scrollY + top}px`;
            element.style.left = `${left}px`;
        };
        position();
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(position) : null;
        observer?.observe(element);
        observer?.observe(document.body);
        window.addEventListener("resize", position);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", position);
        };
    }, [isComposerOpen, selectionInfo, savedId, mobile]);

    const composerContext = useMemo<MobileNoteComposerContext | null>(() => {
        if (!selectionInfo) {
            return null;
        }

        return {
            title: contentTitle,
            sectionTitle: sections?.find(s => s.id === selectionInfo.segmentId)?.title ?? "Saved passage",
            highlightedText: selectionInfo.text,
            existingNoteBody: noteDraft.expected?.note_body ?? null,
        };
    }, [contentTitle, sections, selectionInfo, noteDraft.expected?.note_body]);

    const clearSelectionState = () => {
        clear();
        setSavedId(null);
        setIsComposerOpen(false);
    };
    useImperativeHandle(dismissRef, () => clearSelectionState);

    const offerHighlightReplacement = (
        error: HighlightConflictError,
        selected: SelectionInfo,
        updates?: { note_body?: string | null; color?: string }
    ) => {
        toast.warning("This selection overlaps an existing highlight", {
            description: "Replace the existing passage with this selection?",
            action: {
                label: "Replace",
                onClick: () => {
                    void (async () => {
                        try {
                            const current = updates?.note_body !== undefined
                                ? await loadHighlightForUpdate(error.details.existingHighlightId) : null;
                            if (current?.note_body && !window.confirm("This passage already has a saved note. Replace it with your unfinished edits?")) return;
                            await updateHighlight.mutateAsync({
                                ...(current ? { expected: current, expected_user_id: noteDraft.owner } : {}),
                                id: error.details.existingHighlightId,
                                highlighted_text: selected.text,
                                anchor_start: selected.anchorStart,
                                anchor_end: selected.anchorEnd,
                                ...updates,
                            });
                            noteDraft.discard();
                            toast.success("Highlight replaced");
                            clearSelectionState();
                        } catch (replacementError: any) {
                            toast.error(replacementError.message || "Failed to replace highlight");
                        }
                    })();
                },
            },
        });
    };

    const handleSaveHighlight = async () => {
        if (!selectionInfo) {
            return;
        }

        const selected = selectionInfo;

        try {
            const color = preferredHighlightColor(noteDraft.owner);
            const result = await createHighlight.mutateAsync({
                color,
                content_item_id: contentItemId,
                content_revision: contentRevision ?? null,
                segment_id: selected.segmentId,
                highlighted_text: selected.text,
                anchor_start: selected.anchorStart,
                anchor_end: selected.anchorEnd,
            });

            if (result.disposition === "existing") {
                if (mobile) toast.success("Already highlighted");
                else toast.info("Already highlighted");
                clearSelectionState();
            } else {
                setSavedColor(color);
                setSavedId(result.highlight.id);
            }
        } catch (error: any) {
            if (error instanceof HighlightConflictError) {
                offerHighlightReplacement(error, selected);
                return;
            }

            toast.error(error.message || "Failed to save highlight");
        }
    };

    const handleOpenComposer = () => {
        if (!selectionInfo) {
            return;
        }

        if (!savedId) setSavedColor(preferredHighlightColor(noteDraft.owner));
        setIsComposerOpen(true);
        window.getSelection()?.removeAllRanges();
    };

    const handleCloseComposer = () => {
        if (createHighlight.isPending || updateHighlight.isPending) {
            return;
        }

        clearSelectionState();
    };

    const handleSaveNote = async () => {
        if (!selectionInfo || !draftNote.trim() || !noteDraft.ready) {
            return;
        }

        const selected = selectionInfo;
        const trimmedNote = draftNote.trim();

        try {
            if (savedId) {
                await updateHighlight.mutateAsync({
                    id: savedId, expected: noteDraft.expected, expected_user_id: noteDraft.owner,
                    note_body: trimmedNote, color: draftColor,
                });
            } else {
                const result = await createHighlight.mutateAsync({
                    content_item_id: contentItemId,
                    content_revision: contentRevision ?? null,
                    segment_id: selected.segmentId,
                    highlighted_text: selected.text,
                    expected_user_id: noteDraft.owner,
                    note_body: trimmedNote,
                    color: draftColor,
                    anchor_start: selected.anchorStart,
                    anchor_end: selected.anchorEnd,
                });

                if (result.disposition === "existing") {
                    if (result.highlight.note_body && !window.confirm("This passage already has a saved note. Replace it with your unfinished edits?")) return;
                    await updateHighlight.mutateAsync({
                        expected: result.highlight, expected_user_id: noteDraft.owner,
                        id: result.highlight.id,
                        note_body: trimmedNote,
                        color: draftColor,
                    });
                }

            }
            rememberHighlightColor(draftColor, noteDraft.owner);
            noteDraft.discard();
            toast.success("Highlight & note saved", { position: "top-center" });
            clearSelectionState();
        } catch (error: any) {
            if (error instanceof HighlightConflictError) {
                offerHighlightReplacement(error, selected, {
                    note_body: trimmedNote,
                    color: draftColor,
                });
                return;
            }

            toast.error(error.message || "Failed to save note");
            if (savedId) noteDraft.refresh();
        }
    };

    if (!selectionInfo) return null;

    const pending = createHighlight.isPending || updateHighlight.isPending;
    const actions = (
        <ReaderSelectionActions passage={selectionInfo} mobile={mobile} pending={pending}
            savedId={savedId} savedColor={savedColor} onColor={color => {
                setSavedColor(color);
                rememberHighlightColor(color, noteDraft.owner);
            }}
            onHighlight={handleSaveHighlight} onNote={handleOpenComposer}
            onClose={clearSelectionState} onAsk={onAsk} />
    );

    if (isComposerOpen) {
        return (
            <MobileNoteComposer
                context={composerContext}
                isOpen
                noteValue={draftNote}
                colorValue={draftColor}
                canSave={noteDraft.ready && !!draftNote.trim()}
                isSaving={pending}
                onClose={handleCloseComposer}
                onCancel={() => { noteDraft.discard(); handleCloseComposer(); }}
                draftStatus={noteDraft.owner ? <NoteDraftStatus draft={noteDraft} compact /> :
                    <p role="status" className="text-xs text-muted-foreground">Sign in to save notes.</p>}
                draftReadOnly={!noteDraft.ready}
                onNoteChange={setDraftNote}
                onColorChange={setDraftColor}
                onClear={() => setDraftNote("")}
                onSave={handleSaveNote}
            />
        );
    }

    return createPortal(
        <div className={`reader-${readerTheme} text-foreground`}>
            {mobile ? (
                <MobileSelectionActions selection={selectionInfo} savedId={savedId}>
                    {actions}
                </MobileSelectionActions>
            ) : (
                <div
                    ref={toolbar}
                    data-selection-controls=""
                    onMouseDown={e => e.preventDefault()}
                    className={`app-popover absolute w-max max-w-[calc(100vw-1.5rem)] rounded-2xl border border-foreground/20 bg-card p-1.5 shadow-2xl ${OVERLAY_LAYER_CLASS.popover}`}
                >
                    {actions}
                </div>
            )}
        </div>,
        document.body
    );
}
