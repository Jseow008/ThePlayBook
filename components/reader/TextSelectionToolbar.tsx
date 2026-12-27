"use client";

import { HighlightWaitError } from "@/lib/highlight-requests";
import { useNoteDraft } from "@/hooks/useNoteDraft";
import { NoteDraftStatus } from "@/components/reader/NoteDraftStatus";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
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
    const submitting = useRef(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<Error | null>(null);
    const [checkingReplacement, setCheckingReplacement] = useState(false);
    const createHighlight = useCreateHighlight();
    const updateHighlight = useUpdateHighlight();
    const pending = saving || checkingReplacement || createHighlight.isPending || updateHighlight.isPending;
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

    useEffect(() => {
        setSaveError(null);
    }, [isComposerOpen, selectionInfo, contentItemId, contentRevision, savedId, noteDraft.owner, noteDraft.conflict]);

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

    const replaceHighlight = async (
        error: HighlightConflictError,
        selected: SelectionInfo,
        updates?: { note_body: string; color: HighlightColor }
    ) => {
        if (updates && pending) return;
        if (updates) setCheckingReplacement(true);
        try {
            const current = updates ? await loadHighlightForUpdate(error.details.existingHighlightId) : null;
            if (updates && !noteDraft.isCurrent()) return;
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
        } catch (replacementError) {
            const failure = replacementError instanceof Error ? replacementError : new Error("Failed to replace highlight");
            if (updates) setSaveError(failure);
            else toast.error(failure.message);
        } finally {
            if (updates) setCheckingReplacement(false);
        }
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
                toast.warning("This selection overlaps an existing highlight", {
                    description: "Replace the existing passage with this selection?",
                    action: { label: "Replace", onClick: () => { void replaceHighlight(error, selected); } },
                });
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
        if (pending) {
            return;
        }

        clearSelectionState();
    };

    const handleSaveNote = async () => {
        if (submitting.current || pending || !selectionInfo || !draftNote.trim() || !noteDraft.ready) {
            return;
        }

        const selected = selectionInfo;
        submitting.current = true;
        setSaving(true);
        const trimmedNote = draftNote.trim();
        setSaveError(null);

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

                if (!noteDraft.isCurrent()) return;
                // POST checks the exact range before inserting. A previous save may
                // have committed even if its response never reached this tab.
                if (result.disposition === "existing") {
                    const row = result.highlight;
                    if (row.user_id !== noteDraft.owner || row.content_item_id !== contentItemId
                        || row.content_revision !== (contentRevision ?? null) || row.segment_id !== selected.segmentId
                        || row.highlighted_text !== selected.text || row.anchor_start !== selected.anchorStart
                        || row.anchor_end !== selected.anchorEnd) {
                        setSaveError(new Error("The saved passage differs. Reopen it to review."));
                        return;
                    }
                    if (row.note_body !== trimmedNote || row.color !== draftColor) {
                        if (row.note_body && !window.confirm("This passage already has a saved note. Replace it with your unfinished edits?")) return;
                        await updateHighlight.mutateAsync({
                            expected: row, expected_user_id: noteDraft.owner,
                            id: row.id, note_body: trimmedNote, color: draftColor,
                        });
                    }
                }
            }
            if (!noteDraft.isCurrent()) return;
            rememberHighlightColor(draftColor, noteDraft.owner);
            noteDraft.discard();
            toast.success("Highlight & note saved", { position: "top-center" });
            clearSelectionState();
        } catch (error) {
            if (!noteDraft.isCurrent()) return;
            setSaveError(error instanceof Error ? error : new Error("Could not confirm save."));
            if (savedId && !(error instanceof HighlightWaitError)) noteDraft.refresh();
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

    if (!selectionInfo) return null;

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
        // The modal makes background toasts inert. Keep failures and actions
        // inside it without covering draft recovery or account-change controls.
        let status = noteDraft.owner ? <NoteDraftStatus draft={noteDraft} compact /> :
            <p role="status" className="text-xs text-muted-foreground">Sign in to save notes.</p>;
        if (saving) status = <p role="status" className="text-xs text-muted-foreground">Saving note…</p>;
        if (saveError && noteDraft.ready && !pending) {
            status = <div role="alert" className="app-message text-xs">
                {saveError instanceof HighlightConflictError ? <>
                    Overlaps a highlight.{" "}
                    <button type="button" className="app-focus underline" disabled={!draftNote.trim()}
                        onClick={() => void replaceHighlight(saveError, selectionInfo, { note_body: draftNote.trim(), color: draftColor })}>
                        Replace highlight
                    </button>
                </> : <>
                    {saveError instanceof TypeError || saveError instanceof SyntaxError ? "Could not confirm save. Try again." : saveError.message} Draft kept.
                </>}
            </div>;
        }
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
                draftStatus={status}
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
