"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Lightbulb, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuthUser } from "@/hooks/useAuthUser";
import { getStorageScope } from "@/lib/local-user-storage";
import { useVisualViewportGeometry } from "@/hooks/useVisualViewportGeometry";
import { useOverlayInteractions } from "@/hooks/useOverlayInteractions";
import type { ReaderTheme } from "@/hooks/useReaderSettings";
import {
    useDeleteReflection,
    useSaveReflection,
    type ReflectionWithContent,
} from "@/hooks/useReflections";
import { buildLoginHref, REFLECTION_RESUME_PARAM } from "@/lib/auth-redirect";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";

const REFLECTION_PROMPT = "What idea do you want to remember from this?";
const REFLECTION_MAX_LENGTH = 1_000;

interface ReflectionComposerProps {
    contentRevision?: string | null;
    contentId: string;
    contentTitle: string;
    readerTheme: ReaderTheme;
    isOpen: boolean;
    isAuthenticated: boolean;
    existingReflection: ReflectionWithContent | null;
    returningFromSignIn?: boolean;
    onClose: () => void;
    onSaved: () => void;
}

export function ReflectionComposer(props: ReflectionComposerProps) {
    const user = useAuthUser();
    if (!props.isOpen || user === undefined || Boolean(user) !== props.isAuthenticated) return null;

    const suffix = `${props.contentId}:${props.contentRevision ?? "original"}`;
    const draftKey = `netflux_reflection_draft:v2:${getStorageScope(user?.id)}:${suffix}`;
    return (
        <OpenReflectionComposer
            {...props}
            key={draftKey}
            ownerId={user?.id ?? null}
            draftKey={draftKey}
            guestKey={`netflux_reflection_draft:v2:guest:${suffix}`}
            existingReflection={user && props.existingReflection?.user_id === user.id ? props.existingReflection : null}
        />
    );
}

function OpenReflectionComposer({
    draftKey,
    guestKey,
    ownerId,
    contentRevision,
    contentId,
    contentTitle,
    readerTheme,
    isOpen,
    isAuthenticated,
    existingReflection,
    returningFromSignIn = false,
    onClose,
    onSaved,
}: ReflectionComposerProps & { draftKey: string; guestKey: string; ownerId: string | null }) {
    const viewport = useVisualViewportGeometry();
    const compact = viewport.height !== null && viewport.height <= 420;
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const [edit, setEdit] = useState<string | null>(null);
    const draft = edit ?? existingReflection?.reflection_text ?? "";
    const [isDraftStored, setIsDraftStored] = useState(false);
    const [showSignInPrompt, setShowSignInPrompt] = useState(false);
    const [isDeleteArmed, setIsDeleteArmed] = useState(false);
    const [mounted, setMounted] = useState(false);
    const saveReflection = useSaveReflection();
    const deleteReflection = useDeleteReflection();

    useEffect(() => {
        setMounted(true);
    }, []);

    const persistDraft = useCallback((nextDraft: string) => {
        try {
            if (nextDraft) {
                window.sessionStorage.setItem(draftKey, nextDraft);
                setIsDraftStored(true);
            } else {
                window.sessionStorage.removeItem(draftKey);
                setIsDraftStored(false);
            }
            return true;
        } catch {
            // A draft is a convenience, not a requirement for the feature.
            setIsDraftStored(false);
            return false;
        }
    }, [draftKey]);

    const closeWithDraft = useCallback(() => {
        if (saveReflection.isPending) {
            return;
        }

        captureAnalyticsEvent("reflection_skipped", {
            content_id: contentId,
            route: "/read/[id]",
            user_state: isAuthenticated ? "authenticated" : "anonymous",
        });
        onClose();
    }, [contentId, isAuthenticated, onClose, saveReflection.isPending]);

    useOverlayInteractions({
        enabled: isOpen && mounted,
        containerRef: dialogRef,
        initialFocusRef: textareaRef,
        preventInitialFocusScroll: true,
        onEscape: saveReflection.isPending ? undefined : closeWithDraft,
        scrollLock: { lockDocumentElement: true },
    });

    useEffect(() => {
        try {
            const storage = window.sessionStorage;
            let saved = storage.getItem(draftKey);
            // Only the explicit sign-in action can arm a one-time guest handoff.
            if (ownerId && returningFromSignIn && storage.getItem("netflux_reflection_handoff") === guestKey) {
                storage.removeItem("netflux_reflection_handoff");
                const guest = storage.getItem(guestKey);
                if (saved === null && guest) {
                    storage.setItem(draftKey, guest);
                    storage.removeItem(guestKey);
                    saved = guest;
                }
            }
            if (saved !== null) {
                setEdit(saved);
                setIsDraftStored(true);
            }
        } catch {
            // Writing still works when browser storage is disabled.
        }
    }, [draftKey, guestKey, ownerId, returningFromSignIn]);

    const discardDraft = () => {
        setEdit("");
        persistDraft("");
    };

    const handleSave = async () => {
        const reflectionText = draft.trim();
        if (!reflectionText) {
            textareaRef.current?.focus();
            return;
        }

        if (!isAuthenticated) {
            if (!showSignInPrompt) {
                setShowSignInPrompt(true);
                return;
            }
            if (!persistDraft(reflectionText)) {
                toast.error("Your browser could not keep this draft. Copy it before signing in.");
                return;
            }
            try {
                window.sessionStorage.setItem("netflux_reflection_handoff", guestKey);
            } catch {
                toast.error("Copy this draft before signing in. Browser storage is unavailable.");
                return;
            }
            const returnUrl = new URL(window.location.href);
            returnUrl.searchParams.set(REFLECTION_RESUME_PARAM, "1");
            const returnTo = `${returnUrl.pathname}${returnUrl.search}`;
            window.location.assign(buildLoginHref(returnTo));
            return;
        }

        try {
            if (!ownerId) return;
            await saveReflection.mutateAsync({
                expected_user_id: ownerId,
                content_item_id: contentId,
                content_revision: contentRevision ?? null,
                prompt: REFLECTION_PROMPT,
                reflection_text: reflectionText,
            });
            discardDraft();
            toast.success(existingReflection ? "Reflection updated" : "Reflection saved to your notes");
            onSaved();
            onClose();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to save reflection");
        }
    };

    const handleDelete = async () => {
        if (!existingReflection || deleteReflection.isPending) {
            return;
        }

        if (!isDeleteArmed) {
            setIsDeleteArmed(true);
            return;
        }

        try {
            await deleteReflection.mutateAsync(existingReflection.id);
            discardDraft();
            toast.success("Reflection deleted");
            onSaved();
            onClose();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to delete reflection");
        }
    };

    if (!mounted || !isOpen) {
        return null;
    }

    return createPortal(
        <>
            <button
                type="button"
                aria-label="Close reflection"
                onClick={closeWithDraft}
                disabled={saveReflection.isPending}
                className={cn("fixed inset-0 bg-black/70 backdrop-blur-sm", OVERLAY_LAYER_CLASS.panel)}
            />

            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="reflection-composer-title"
                style={viewport.height === null ? undefined : {
                    bottom: viewport.bottomInset, maxHeight: viewport.height, top: compact ? "auto" : undefined,
                }}
                tabIndex={-1}
                className={cn(
                    compact && "reflection-compact",
                    "fixed inset-x-0 bottom-0 flex max-h-[100dvh] justify-center sm:inset-0 sm:items-center sm:px-4",
                    OVERLAY_LAYER_CLASS.panel
                )}
            >
                <div
                    className={cn(
                        `reader-${readerTheme}`,
                        "relative flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-white/10 bg-background/96 shadow-[0_-20px_60px_-28px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:max-h-[80dvh] sm:rounded-[1.75rem]"
                    )}
                >
                    <div className="reflection-handle mx-auto mt-3 h-1.5 w-12 rounded-full bg-white/14 sm:hidden" />
                    <div className="reflection-header flex shrink-0 items-start justify-between gap-4 border-b reader-divider border-white/8 px-5 pb-4 pt-4 sm:px-6 sm:pt-5">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 text-primary">
                                <Lightbulb className="size-4" aria-hidden="true" />
                                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em]">Reflection</p>
                            </div>
                            <h2 id="reflection-composer-title" className="mt-1 text-lg font-semibold text-foreground">
                                Take a moment to reflect
                            </h2>
                            <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{contentTitle}</p>
                        </div>
                        <button
                            type="button"
                            onClick={closeWithDraft}
                            disabled={saveReflection.isPending}
                            className="flex size-11 shrink-0 items-center justify-center rounded-full p-2 text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                            aria-label="Close reflection"
                        >
                            <X className="size-4" />
                        </button>
                    </div>

                    <div className="reflection-body min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                        <p id="reflection-composer-prompt" className="text-base font-medium leading-7 text-foreground">{REFLECTION_PROMPT}</p>
                        <textarea
                            ref={textareaRef}
                            aria-labelledby="reflection-composer-prompt"
                            aria-describedby="reflection-composer-help"
                            value={draft}
                            onChange={(event) => {
                                setEdit(event.target.value);
                                persistDraft(event.target.value);
                            }}
                            maxLength={REFLECTION_MAX_LENGTH}
                            placeholder="A few sentences is enough."
                            className="note-input mt-4 min-h-40 w-full resize-none rounded-2xl border border-white/10 bg-card/35 px-4 py-3 text-sm leading-6 text-foreground placeholder:text-muted-foreground/65 focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                            <span>Private to you</span>
                            <span>{draft.length} / {REFLECTION_MAX_LENGTH}</span>
                        </div>
                        <p id="reflection-composer-help" className="sr-only">Private to you. Maximum {REFLECTION_MAX_LENGTH} characters.</p>
                        <div className="mt-2 min-h-5">
                            {draft && isDraftStored && (
                                <p role="status" className="text-xs text-muted-foreground">
                                    Draft saved in this browser.
                                </p>
                            )}
                        </div>
                        {showSignInPrompt && !isAuthenticated && (
                            <p role="status" className="mt-3 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">
                                Sign in to save your reflection. Your draft will still be here when you return.
                            </p>
                        )}
                        {returningFromSignIn && (
                            <p role="status" className="mt-3 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">
                                Review your draft before saving. If you already have a reflection for this read, saving will replace it.
                            </p>
                        )}
                    </div>

                    <div className="reflection-footer grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t reader-divider border-white/8 bg-background/92 px-5 py-4 safe-area-pb-md sm:px-6 sm:pb-4">
                        <div className="flex flex-wrap items-center gap-2">
                            {existingReflection ? (
                                <button
                                    type="button"
                                    onClick={() => void handleDelete()}
                                    disabled={saveReflection.isPending || deleteReflection.isPending}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                                >
                                    <Trash2 className="size-3.5" />
                                    {isDeleteArmed ? "Confirm delete" : "Delete reflection"}
                                </button>
                            ) : draft && (
                                <button
                                    type="button"
                                    onClick={discardDraft}
                                    disabled={saveReflection.isPending}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                                >
                                    <Trash2 className="size-3.5" />
                                    Clear draft
                                </button>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => void handleSave()}
                            disabled={!draft.trim() || saveReflection.isPending || deleteReflection.isPending}
                            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:border disabled:border-border/60 disabled:bg-muted disabled:text-muted-foreground disabled:hover:bg-muted"
                        >
                            {saveReflection.isPending && <Loader2 className="size-4 animate-spin" />}
                            {isAuthenticated ? "Save reflection" : showSignInPrompt ? "Continue to sign in" : "Save reflection"}
                        </button>
                    </div>
                </div>
            </div>
        </>,
        document.body
    );
}
