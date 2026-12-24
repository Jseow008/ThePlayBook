"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Loader2, StickyNote, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { HIGHLIGHT_COLOR_CLASSES, type HighlightColor } from "@/lib/highlight-utils";
import { useReaderSettings } from "@/hooks/useReaderSettings";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";

import { useVisualViewportGeometry } from "@/hooks/useVisualViewportGeometry";
import { HighlightColors } from "./HighlightColors";

export interface MobileNoteComposerContext {
    title: string;
    sectionTitle: string;
    highlightedText: string;
    existingNoteBody?: string | null;
}

interface MobileNoteComposerProps {
    context: MobileNoteComposerContext | null;
    isOpen: boolean;
    noteValue: string;
    colorValue: HighlightColor;
    canSave: boolean;
    isSaving: boolean;
    onClose: () => void;
    onCancel?: () => void;
    draftStatus?: ReactNode;
    draftReadOnly?: boolean;
    onNoteChange: (value: string) => void;
    onColorChange: (value: HighlightColor) => void;
    onClear: () => void;
    onSave: () => void;
}

export function MobileNoteComposer({
    context,
    isOpen,
    noteValue,
    colorValue,
    canSave,
    isSaving,
    onClose,
    onCancel,
    draftStatus,
    draftReadOnly,
    onNoteChange,
    onColorChange,
    onClear,
    onSave,
}: MobileNoteComposerProps) {
    const [mounted, setMounted] = useState(false);
    const { readerTheme } = useReaderSettings();
    const { height, bottomInset } = useVisualViewportGeometry();
    const compact = height !== null && height < 360;
    const short = height !== null && height < 270;
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [optionsOpen, setOptionsOpen] = useState(false);
    const colorButton = useRef<HTMLButtonElement>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (isOpen) return;
        setPaletteOpen(false);
        setOptionsOpen(false);
    }, [isOpen]);

    useOverlayInteractions({
        enabled: isOpen && mounted,
        containerRef: dialogRef,
        initialFocusRef: textareaRef,
        onEscape: isSaving ? undefined : () => {
            if (paletteOpen) { setPaletteOpen(false); colorButton.current?.focus(); }
            else if (optionsOpen) setOptionsOpen(false);
            else onClose();
        },
        isolateBackground: true,
        scrollLock: { lockDocumentElement: true },
    });

    if (!mounted || !isOpen || !context) {
        return null;
    }

    const noteText = context.existingNoteBody?.trim() || "";
    const isExistingNote = noteText.length > 0;
    const colorClasses = HIGHLIGHT_COLOR_CLASSES[colorValue];
    const sectionTitle = context.sectionTitle || "Saved highlight";

    return createPortal(
        <div className={`reader-${readerTheme} text-foreground`}>
            <div aria-hidden="true" onClick={isSaving ? undefined : onClose}
                className={cn("fixed inset-0 bg-black/60 backdrop-blur-sm", OVERLAY_LAYER_CLASS.composerBackdrop)} />
            <div className={cn("pointer-events-none fixed inset-x-0 flex items-end justify-center sm:items-center", OVERLAY_LAYER_CLASS.composer)}
                style={{ bottom: bottomInset, height: height ?? "100dvh" }}>
                <div ref={dialogRef} role="dialog" aria-modal="true" tabIndex={-1}
                    aria-labelledby="reader-mobile-note-composer-title"
                    className="ph-no-capture pointer-events-auto flex max-h-full w-full flex-col rounded-t-3xl border border-border bg-card px-5 pb-[max(0.75rem,var(--safe-area-bottom))] shadow-2xl sm:max-w-md sm:rounded-3xl">
                    {!compact && <div className="mx-auto mt-3 h-1 w-11 shrink-0 rounded-full bg-foreground/25 sm:hidden" />}
                    <div className={cn("flex shrink-0 items-center gap-2", !compact && "py-1 sm:py-3")}>
                        <StickyNote className="size-5 text-selection-ink" />
                        <h2 id="reader-mobile-note-composer-title" className="mr-auto text-lg font-semibold">
                            {isExistingNote ? "Edit note" : "Add note"}
                        </h2>
                        <button type="button" aria-label="Close note composer" disabled={isSaving} onClick={onClose}
                            className="app-focus -mr-2 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
                            <X className="size-5" />
                        </button>
                    </div>
                    <div className="min-h-0 overflow-y-auto overscroll-contain px-1 pb-1">
                        <blockquote aria-label={sectionTitle} title={context.title}
                            className={cn("overflow-auto border-l-[3px] pl-3 font-serif text-base leading-relaxed wrap-anywhere", colorClasses.border,
                                compact ? "mb-2" : "mb-4 max-h-28")}
                            style={compact ? { maxHeight: Math.max(26, Math.min(78, height - (short ? 184 : 224))) } : undefined}>
                            {context.highlightedText}
                        </blockquote>
                        <textarea
                            ref={textareaRef}
                            aria-label="Your note"
                            readOnly={draftReadOnly || isSaving}
                            value={noteValue}
                            onChange={event => onNoteChange(event.target.value)}
                            placeholder="Capture why this passage matters."
                            className={cn("note-input app-focus block w-full rounded-xl border border-border bg-background px-3 text-base leading-6 text-foreground placeholder:text-muted-foreground",
                                compact ? "resize-none" : "min-h-24 resize-y py-3",
                                compact && (short ? "py-1" : "py-2"))}
                            rows={short ? 2 : 3}
                        />
                        {paletteOpen && <HighlightColors value={colorValue} disabled={isSaving || !!draftReadOnly}
                            onChange={color => {
                                onColorChange(color);
                                setPaletteOpen(false);
                                colorButton.current?.focus();
                            }} />}
                        {optionsOpen && (
                            <div className="flex flex-wrap gap-4 text-sm">
                                <button type="button" className="app-focus min-h-11" onClick={() => { onClear(); setOptionsOpen(false); textareaRef.current?.focus(); }}>Clear text</button>
                                <button type="button" className="app-focus min-h-11 text-red-400" onClick={onCancel}>Discard draft</button>
                            </div>
                        )}
                    </div>
                    <div className="mt-2 flex max-h-[42%] shrink-0 items-center gap-1 overflow-y-auto">
                        <button type="button" ref={colorButton} disabled={draftReadOnly || isSaving}
                            aria-label={`Highlight colour, ${colorValue}`} aria-expanded={paletteOpen}
                            className="app-focus flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg"
                            onClick={() => { setOptionsOpen(false); setPaletteOpen(!paletteOpen); }}>
                            <span className={cn("size-5 rounded-full", colorClasses.swatch)} />
                            <ChevronDown className="size-3.5 text-muted-foreground" />
                        </button>
                        <div className="min-w-0 flex-1">{draftStatus}</div>
                        {onCancel && noteValue && !draftReadOnly && (
                            <button type="button" className="app-focus size-11 shrink-0 rounded-full text-muted-foreground hover:bg-secondary"
                                aria-label="Draft options" aria-expanded={optionsOpen} disabled={isSaving}
                                onClick={() => { setPaletteOpen(false); setOptionsOpen(!optionsOpen); }}>•••</button>
                        )}
                        <button type="button" onClick={onSave} disabled={!canSave || isSaving}
                            className="app-focus inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-45 sm:px-5">
                            {isSaving && <Loader2 className="size-4 motion-safe:animate-spin" />}
                            {isExistingNote ? (noteValue.trim() ? "Save changes" : "Remove note") : "Save note"}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
