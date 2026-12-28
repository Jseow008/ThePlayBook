"use client";

import { findSearchPassageRange } from "./search-passage-range";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, type ReactNode } from "react";
import { useInsights } from "@/hooks/useInsights";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, MessageCircleQuestion, List } from "lucide-react";
import { toast } from "sonner";
import { ReaderHeroHeader } from "./ReaderHeroHeader";
import type { AudioTimeChangeMetadata } from "./AudioPlayer";
import { SegmentAccordion } from "./SegmentAccordion";
import type { ContentItemWithSegments, QuickMode } from "@/types/domain";
import { useReadingProgress, type ReadingProgressData } from "@/hooks/useReadingProgress";
import { useReadingTimer } from "@/hooks/useReadingTimer";
import { useReaderSettings } from "@/hooks/useReaderSettings";
import { ContentFeedback } from "@/components/ui/ContentFeedback";

const CompletionCard = dynamic(() => import("./CompletionCard").then((mod) => mod.CompletionCard));
import type { ReaderPassage } from "./selection-utils";
import { TextSelectionToolbar } from "./TextSelectionToolbar";
const NotesDrawer = dynamic(() => import("./NotesDrawer").then((mod) => mod.NotesDrawer));
import { useHighlights, useHighlight } from "@/hooks/useHighlights";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { VIEWPORT_QUERIES } from "@/lib/breakpoints";
import { buildCanonicalReadPath } from "@/lib/content-paths";
import { HighlightPopover } from "./HighlightPopover";
import { findCompletedSegmentIdsForPlaybackTime, findSegmentIdForPlaybackTime } from "@/lib/reader-audio-sync";
import { captureAnalyticsEvent } from "@/lib/analytics";
import { consumeConfirmedFocusRead } from "@/lib/focus-read-attribution";
import { cn } from "@/lib/utils";
import {
    clearScopedAudioResume,
    readScopedAudioResume,
    writeScopedAudioResume,
} from "@/lib/local-user-storage";
import { OVERLAY_LAYER_CLASS } from "@/lib/overlay-layers";
import { REFLECTION_RESUME_PARAM } from "@/lib/auth-redirect";
import { GuestProgressChoice } from "./GuestProgressChoice";
import { ReaderSyncStatus } from "./ReaderSyncStatus";

/**
 * Reader View — Accordion Layout
 *
 * Single-column layout replacing the old 3-column sidebar + content + actions.
 * All segments are shown as an accordion list. Users expand one at a time.
 * Consistent across desktop and mobile.
 */

interface ReaderViewProps {
    content: ContentItemWithSegments;
    archiveVersionNotice?: ReactNode;
    earlierVersionNotice?: ReactNode;
}


const AuthorChat = dynamic(
    () => import("./AuthorChat").then((mod) => mod.AuthorChat),
    {
        loading: () => (
            <div className={`fixed inset-0 ${OVERLAY_LAYER_CLASS.popover} flex items-center justify-center bg-background/95 backdrop-blur-md`}>
                <div
                    role="status"
                    className="rounded-2xl border border-border/50 bg-card/70 px-5 py-3 text-sm font-medium text-muted-foreground"
                >
                    Opening chat...
                </div>
            </div>
        ),
        ssr: false,
    }
);
const ReturnedReflection = dynamic(() => import("./ReturnedReflection").then((mod) => mod.ReturnedReflection));

function escapeAttributeSelector(value: string) {
    return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function wait(ms: number) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

type SectionEdit = "complete" | "incomplete" | "listened";
interface ProgressEdits {
    sections: Map<string, SectionEdit>;
    maxIndex: number;
}

// A late library read supplies the baseline, never a replacement for this
// visit's edits. Audio must also respect an earlier manual "incomplete".
function mergeProgress(saved: ReadingProgressData | null, ids: Set<string>, edits: ProgressEdits | null) {
    const completed = new Set((saved?.completed ?? []).filter(id => ids.has(id)));
    const incomplete = new Set((saved?.manuallyIncomplete ?? []).filter(id => ids.has(id) && !completed.has(id)));
    for (const [id, edit] of edits?.sections ?? []) {
        if (!ids.has(id) || (edit === "listened" && incomplete.has(id))) continue;
        if (edit === "incomplete") {
            completed.delete(id);
            incomplete.add(id);
        } else {
            completed.add(id);
            incomplete.delete(id);
        }
    }
    const maxIndex = Math.min(ids.size - 1, Math.max(-1, saved?.maxSegmentIndex ?? saved?.lastSegmentIndex ?? -1, edits?.maxIndex ?? -1));
    return { completed, incomplete, maxIndex };
}

export function ReaderView(props: ReaderViewProps) {
    const { storageScope, isResolvingOwner } = useReadingProgress();
    // Tear down the player, deferred saves and selections together. Cleanup
    // retains the old scope and cannot adopt the next reader's playhead.
    return <ScopedReader key={JSON.stringify([isResolvingOwner ? "resolving" : storageScope, props.content.id, props.content.audio_url])} {...props} />;
}

function ScopedReader({ content, archiveVersionNotice, earlierVersionNotice }: ReaderViewProps) {
    const quickMode = content.quick_mode_json as QuickMode | null;
    const segmentIdSet = useMemo(() => new Set(content.segments.map((segment) => segment.id)), [content.segments]);
    const segmentIds = useMemo(() => content.segments.map((segment) => segment.id), [content.segments]);
    const [maxSegmentIndex, setMaxSegmentIndex] = useState(-1);
    const [completedSegments, setCompletedSegments] = useState<Set<string>>(new Set());
    const [manuallyIncompleteSegments, setManuallyIncompleteSegments] = useState<Set<string>>(new Set());
    const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
    const [popoverHighlightId, setPopoverHighlightId] = useState<string | null>(null);
    const highlightTriggerRef = useRef<HTMLElement | null>(null);
    const [activeHighlightPosition, setActiveHighlightPosition] = useState<{
        top: number;
        left: number;
        width: number;
        height: number;
    } | null>(null);
    const [popoverMode, setPopoverMode] = useState<"preview" | "full">("full");
    const popoverModeRef = useRef(popoverMode);
    useLayoutEffect(() => { popoverModeRef.current = popoverMode; }, [popoverMode]);
    const [expandedSegmentId, setExpandedSegmentId] = useState<string | null>(null);
    const [isNotesDrawerOpen, setIsNotesDrawerOpen] = useState(false);
    const [isPopoverHovered, setIsPopoverHovered] = useState(false);
    const [popoverPortalEl, setPopoverPortalEl] = useState<HTMLDivElement | null>(null);
    const [popoverPortalHost, setPopoverPortalHost] = useState<HTMLElement | null>(null);
    useEffect(() => { setPopoverPortalHost(document.body); }, []);
    const popoverCloseTimeoutRef = useRef<number | null>(null);
    const [showAuthorChat, setShowAuthorChat] = useState(false);
    const [chatPassage, setChatPassage] = useState<ReaderPassage | null>(null);
    const passageReturnRef = useRef<HTMLElement | null>(null);
    const askPassage = (passage: ReaderPassage) => {
        // The selection toolbar unmounts when chat opens. Return to the same section.
        passageReturnRef.current = document.querySelector(
            `[data-segment-id="${escapeAttributeSelector(passage.segmentId)}"]`
        );
        setChatPassage(passage);
        setShowAuthorChat(true);
    };
    const [audioCurrentTimeSec, setAudioCurrentTimeSec] = useState(0);
    const [audioDurationSec, setAudioDurationSec] = useState(0);
    const [initialAudioTimeSec, setInitialAudioTimeSec] = useState(0);
    const [hasSyncedAudioPosition, setHasSyncedAudioPosition] = useState(false);
    const [isAudioFollowEnabled, setIsAudioFollowEnabled] = useState(true);
    const [selectingPassage, setSelectingPassage] = useState(false);
    const clearPassage = useRef<(() => void) | null>(null);
    const [isAudioPlaying, setIsAudioPlaying] = useState(false);
    const [isAudioMiniPlayerVisible, setIsAudioMiniPlayerVisible] = useState(false);
    const [audioMiniPlayerBottomInset, setAudioMiniPlayerBottomInset] = useState(0);
    const [listened, setListened] = useState<{ from: number; continuousFrom: number; to: number; ended: boolean } | null>(null);
    const creditedInterval = useRef<typeof listened>(null);
    const [hasPendingProgressSave, setHasPendingProgressSave] = useState(false);
    const [saveRefused, setSaveRefused] = useState(false);
    const [segmentScrollRequest, setSegmentScrollRequest] = useState<{
        segmentId: string;
        initialScrollY: number;
        requestId: number;
        focusAfterScroll?: boolean;
        explicitFollow?: boolean;
    } | null>(null);
    const [progressChoiceDestination, setProgressChoiceDestination] = useState<
        { kind: "segment"; segmentId: string } | { kind: "completion"; afterCollapse?: boolean; scopeKey?: string } | null
    >(null);
    const [celebrationRequest, setCelebrationRequest] = useState<string | null>(null);
    const completionRef = useRef<HTMLDivElement | null>(null);
    const latestAudioStateRef = useRef({ timeSec: 0, durationSec: 0 });
    const openedContentIdRef = useRef<string | null>(null);
    const handledReaderEntryRef = useRef<string | null>(null);
    const lastPersistedAudioTimeRef = useRef<number | null>(null);
    const pendingEdits = useRef<ProgressEdits | null>(null);
    const finishUndo = useRef<{
        previous: ReadingProgressData | null;
        edits: ProgressEdits | null;
        submitted: boolean;
    } | null>(null);
    const progressSnapshotRef = useRef<ReadingProgressData | null>(null);
    const {
        saveReadingProgress,
        removeFromProgress,
        getProgress,
        isLoaded: readingProgressLoaded,
        storageScope,
        isResolvingOwner,
    } = useReadingProgress();
    const { data: listedHighlights = [], isLoading: highlightsLoading, error: highlightsError } = useHighlights(content.id, { limit: 50 });
    const { readerTheme, fontFamily, fontSize, lineHeight } = useReaderSettings();
    const isReaderInteractionDesktop = useMediaQuery(VIEWPORT_QUERIES.readerInteractionDesktop);
    const searchParams = useSearchParams();
    const passageId = searchParams.get("passage");
    const insightId = searchParams.get("insightId");
    const insightAccount = storageScope?.startsWith("user:") ? storageScope.slice(5) : undefined;
    const linked = useInsights(insightId ? insightAccount : undefined, { content: content.id, id: insightId ?? undefined });
    const insight = linked.rows[0];
    const linkedPassage = insight?.source.kind === "passage" && insight.source.passage.segmentId === passageId
        ? insight.source.passage : null;
    const passageMatch = linkedPassage?.text ?? searchParams.get("match")?.slice(0, 280) ?? "";
    const discussInsight = !!insight && searchParams.get("discuss") === "1"
        && (insight.source.kind === "author" || !!linkedPassage);
    const isOverviewPassage = passageId === "overview" && Boolean(quickMode?.big_idea);
    const destinationId = searchParams.get("highlightId");
    const destination = useHighlight(destinationId, content.id);
    const highlights = useMemo(() => destination.data && !listedHighlights.some(item => item.id === destination.data?.id)
        ? [...listedHighlights, destination.data] : listedHighlights, [listedHighlights, destination.data]);
    const destinationKey = `${storageScope}:${content.id}:${destinationId ?? ""}`;
    const [destinationStatus, setDestinationStatus] = useState<{ key: string; state: "locating" | "located" | "unmatched" }>({ key: destinationKey, state: "locating" });
    const destinationState = destinationStatus.key === destinationKey ? destinationStatus.state : "locating";
    const currentDestinationRef = useRef(destinationKey);
    useLayoutEffect(() => { currentDestinationRef.current = destinationKey; }, [destinationKey]);
    useEffect(() => () => { currentDestinationRef.current = ""; }, []);

    const readerEntryKey = `${content.id}:${content.audio_url ?? ""}`;
    const celebrationScopeKey = `${storageScope}:${readerEntryKey}`;
    const consumeCelebration = useCallback(() => {
        setCelebrationRequest(current => current === celebrationScopeKey ? null : current);
    }, [celebrationScopeKey]);
    const popoverHighlight = popoverHighlightId
        ? highlights.find((highlight) => highlight.id === popoverHighlightId) ?? null
        : null;
    const spotlightTimeoutRef = useRef<number | null>(null);
    const handledUrlHighlightRef = useRef<string | null>(null);
    const sectionMeta = useMemo(
        () =>
            content.segments.map((segment, index) => ({
                id: segment.id,
                title: segment.title || `Segment ${index + 1}`,
            })),
        [content.segments]
    );
    const activeNarrationSegmentId = useMemo(
        () => findSegmentIdForPlaybackTime(content.segments, audioCurrentTimeSec),
        [audioCurrentTimeSec, content.segments]
    );
    const activeNarratedSegmentId = isAudioPlaying
        ? activeNarrationSegmentId
        : null;
    const authorName = content.author || "the Author";

    useEffect(() => {
        if (openedContentIdRef.current === content.id) {
            return;
        }

        openedContentIdRef.current = content.id;
        const focusAttribution = consumeConfirmedFocusRead(content.id);
        if (focusAttribution) {
            captureAnalyticsEvent("focus_card_action", { ...focusAttribution, action: "summary_opened" });
        }
        captureAnalyticsEvent("content_opened", {
            content_id: content.id,
            content_type: content.type,
            category: content.category ?? undefined,
            source: "reader",
            route: "/read/[id]",
        });
    }, [content.category, content.id, content.type]);

    const handleAudioTimeChange = useCallback((timeSec: number, metadata?: AudioTimeChangeMetadata) => {
        if (metadata?.source) {
            // An explicit seek owns this visit's position, even before progress loads.
            handledReaderEntryRef.current = readerEntryKey;
        }
        latestAudioStateRef.current = {
            timeSec,
            durationSec: metadata?.durationSec ?? 0,
        };
        setHasSyncedAudioPosition(true);
        if (metadata?.playedFromSec !== undefined) {
            setListened({
                from: metadata.playedFromSec,
                continuousFrom: metadata.continuousFromSec ?? metadata.playedFromSec,
                to: metadata.isEnded ? Math.max(timeSec, metadata.durationSec) : timeSec,
                ended: metadata.isEnded,
            });
        }
        setAudioCurrentTimeSec(timeSec);
        setAudioDurationSec(metadata?.durationSec ?? 0);
        if (metadata?.source === "hero-seek") {
            setIsAudioFollowEnabled(false);
            setSegmentScrollRequest(null);
        }
    }, [readerEntryKey]);
    const handleAudioPlaybackStateChange = useCallback((isPlaying: boolean) => {
        if (isPlaying) {
            // Native play fires before play() resolves, so late hydration and the
            // first progress save cannot re-enter resume initialization.
            handledReaderEntryRef.current = readerEntryKey;
        }
        setIsAudioPlaying(isPlaying);
    }, [readerEntryKey]);
    // The playhead still records listening progress. Only explicit Follow
    // can move the accordion again after a passage interaction.
    const suspendAudioFollow = useCallback(() => {
        if (!content.audio_url) return;
        setIsAudioFollowEnabled(false);
        setSegmentScrollRequest(null);
    }, [content.audio_url]);
    const handleExpandedSegmentChange = useCallback((segmentId: string | null) => {
        handledReaderEntryRef.current = readerEntryKey;
        setExpandedSegmentId(segmentId);
        if (!segmentId || (hasSyncedAudioPosition && activeNarrationSegmentId && segmentId !== activeNarrationSegmentId)) {
            suspendAudioFollow();
        }
    }, [activeNarrationSegmentId, hasSyncedAudioPosition, readerEntryKey, suspendAudioFollow]);
    const nextScrollRequest = useRef(0);
    const requestSegmentScroll = useCallback((segmentId: string, initialScrollY = window.scrollY, options?: { focusAfterScroll?: boolean; explicitFollow?: boolean }) => {
        setSegmentScrollRequest({
            segmentId,
            initialScrollY,
            focusAfterScroll: options?.focusAfterScroll,
            explicitFollow: options?.explicitFollow,
            requestId: ++nextScrollRequest.current,
        });
    }, []);
    const handleProgressChosen = useCallback((progress: ReadingProgressData | null) => {
        const completed = new Set((progress?.completed ?? []).filter((id) => segmentIdSet.has(id)));
        const manuallyIncomplete = new Set((progress?.manuallyIncomplete ?? []).filter((id) => segmentIdSet.has(id) && !completed.has(id)));
        const nextSegment = content.segments.find((segment) => !completed.has(segment.id));
        const savedIndex = progress?.maxSegmentIndex ?? progress?.lastSegmentIndex ?? -1;

        handledReaderEntryRef.current = readerEntryKey;
        setCompletedSegments(completed);
        setManuallyIncompleteSegments(manuallyIncomplete);
        setMaxSegmentIndex(Math.min(content.segments.length - 1, Math.max(-1, savedIndex)));
        pendingEdits.current = null;
        finishUndo.current = null;
        setSaveRefused(false);
        setHasPendingProgressSave(false);
        setSegmentScrollRequest(null);

        if (!nextSegment) {
            setExpandedSegmentId(null);
            setIsAudioFollowEnabled(false);
            setProgressChoiceDestination({ kind: "completion" });
            return;
        }

        setExpandedSegmentId(nextSegment.id);
        setProgressChoiceDestination({ kind: "segment", segmentId: nextSegment.id });
        if (content.audio_url) {
            const segmentAudioStart = Math.max(0, nextSegment.start_time_sec ?? 0);
            setInitialAudioTimeSec(segmentAudioStart);
            setAudioCurrentTimeSec(segmentAudioStart);
            latestAudioStateRef.current = { timeSec: segmentAudioStart, durationSec: 0 };
            setListened(null);
            setIsAudioFollowEnabled(true);
        }
    }, [content.audio_url, content.segments, readerEntryKey, segmentIdSet]);
    const handleSelecting = useCallback((active: boolean) => {
        if (active) setSegmentScrollRequest(null);
        setSelectingPassage(active);
    }, []);
    const holdCurrentPlayback = hasSyncedAudioPosition || isAudioPlaying ? suspendAudioFollow : undefined;
    const changeNotesDrawer = useCallback((open: boolean) => {
        if (open) holdCurrentPlayback?.();
        setIsNotesDrawerOpen(open);
    }, [holdCurrentPlayback]);
    const resumeAudioFollow = useCallback(() => {
        clearPassage.current?.();
        setSelectingPassage(false);
        setIsAudioFollowEnabled(true);

        if (activeNarrationSegmentId) {
            setExpandedSegmentId(activeNarrationSegmentId);
            requestSegmentScroll(activeNarrationSegmentId, window.scrollY, { focusAfterScroll: true, explicitFollow: true });
        }
    }, [activeNarrationSegmentId, requestSegmentScroll]);
    const handleAudioPlaybackStarted = useCallback((timeSec: number) => {
        if (!isAudioFollowEnabled || selectingPassage) {
            return;
        }

        const segmentId = findSegmentIdForPlaybackTime(content.segments, timeSec)
            ?? content.segments[0]?.id;
        if (!segmentId) {
            return;
        }

        setExpandedSegmentId(segmentId);
        requestSegmentScroll(segmentId, window.scrollY);
    }, [content.segments, isAudioFollowEnabled, requestSegmentScroll, selectingPassage]);

    // Continue tracking reading activity for analytics without displaying a live timer.
    useReadingTimer(isResolvingOwner ? undefined : content.id, storageScope);

    const savedProgress = getProgress(content.id);
    const buildProgressSnapshot = useCallback((
        completedSegmentIds: Set<string>,
        lastSegmentIndex: number,
        manuallyIncompleteSegmentIds: Set<string>,
    ): ReadingProgressData | null => {
        const hasMeaningfulProgress = completedSegmentIds.size > 0 || lastSegmentIndex >= 0;
        if (!hasMeaningfulProgress) {
            return null;
        }

        const isCompleted = content.segments.length > 0
            && content.segments.every((segment) => completedSegmentIds.has(segment.id));
        const manuallyIncomplete = Array.from(manuallyIncompleteSegmentIds)
            .filter((id) => !completedSegmentIds.has(id));

        return {
            completed: Array.from(completedSegmentIds),
            ...(manuallyIncomplete.length > 0 ? { manuallyIncomplete } : {}),
            lastSegmentIndex,
            maxSegmentIndex: lastSegmentIndex,
            lastReadAt: new Date().toISOString(),
            isCompleted,
            itemId: content.id,
            totalSegments: content.segments.length,
        };
    }, [content.id, content.segments]);
    const progressSnapshot = useMemo<ReadingProgressData | null>(
        () => buildProgressSnapshot(completedSegments, maxSegmentIndex, manuallyIncompleteSegments),
        [buildProgressSnapshot, completedSegments, maxSegmentIndex, manuallyIncompleteSegments]
    );
    const queueEdit = useCallback((index: number, id?: string, edit?: SectionEdit) => {
        finishUndo.current = null;
        const sections = new Map(pendingEdits.current?.sections);
        if (id && edit) sections.set(id, edit);
        pendingEdits.current = { sections, maxIndex: Math.max(pendingEdits.current?.maxIndex ?? -1, index) };
        setHasPendingProgressSave(true);
    }, []);

    const persistReadingProgress = useCallback(() => {
        if (!pendingEdits.current || !progressSnapshotRef.current || isResolvingOwner) return;
        const refused = saveReadingProgress(content.id, progressSnapshotRef.current) === false;
        setSaveRefused(refused);
        if (!refused) {
            pendingEdits.current = null;
            if (finishUndo.current) finishUndo.current.submitted = true;
        }
        setHasPendingProgressSave(false);
    }, [content.id, isResolvingOwner, saveReadingProgress]);
    const flushProgress = useRef(persistReadingProgress);
    useLayoutEffect(() => { flushProgress.current = persistReadingProgress; }, [persistReadingProgress]);

    const persistAudioResume = useCallback((timeSec: number, durationSec: number, force = false) => {
        if (isResolvingOwner || typeof window === "undefined" || !content.audio_url) {
            return;
        }

        const roundedTimeSec = Math.max(0, Math.floor(timeSec));
        const effectiveDurationSec = Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0;

        if (
            roundedTimeSec < 1
            || (effectiveDurationSec > 0 && roundedTimeSec >= Math.max(0, Math.floor(effectiveDurationSec) - 1))
        ) {
            clearScopedAudioResume(localStorage, storageScope, content.id);
            lastPersistedAudioTimeRef.current = 0;
            return;
        }

        if (
            !force
            && lastPersistedAudioTimeRef.current !== null
            && Math.abs(roundedTimeSec - lastPersistedAudioTimeRef.current) < 5
        ) {
            return;
        }

        writeScopedAudioResume(localStorage, storageScope, content.id, {
            currentTimeSec: roundedTimeSec,
            lastUpdatedAt: new Date().toISOString(),
            audioSource: content.audio_url,
        });
        lastPersistedAudioTimeRef.current = roundedTimeSec;
    }, [content.audio_url, content.id, isResolvingOwner, storageScope]);

    useLayoutEffect(() => {
        progressSnapshotRef.current = progressSnapshot;
    }, [progressSnapshot]);

    useEffect(() => {
        const state = mergeProgress(savedProgress, segmentIdSet, pendingEdits.current);
        setCompletedSegments(state.completed);
        setManuallyIncompleteSegments(state.incomplete);
        setMaxSegmentIndex(state.maxIndex);
        const undo = finishUndo.current;
        if (undo && !undo.submitted) {
            const prior = mergeProgress(savedProgress, segmentIdSet, undo.edits);
            undo.previous = buildProgressSnapshot(prior.completed, prior.maxIndex, prior.incomplete);
        } else if (undo && !savedProgress?.isCompleted) {
            // Another session has already superseded this Finish.
            finishUndo.current = null;
        }
    }, [buildProgressSnapshot, savedProgress, segmentIdSet]);

    useEffect(() => {
        const shouldPreserveEntryDecision = handledReaderEntryRef.current === readerEntryKey;

        if (!shouldPreserveEntryDecision) {
            setAudioCurrentTimeSec(0);
            setAudioDurationSec(0);
            setInitialAudioTimeSec(0);
            setHasSyncedAudioPosition(false);
            setListened(null);
            setIsAudioFollowEnabled(true);
            setSelectingPassage(false);
            setIsAudioPlaying(false);
            lastPersistedAudioTimeRef.current = null;
            latestAudioStateRef.current = { timeSec: 0, durationSec: 0 };
            setExpandedSegmentId(null);
            setSegmentScrollRequest(null);
        }

        setCelebrationRequest(null);
    }, [readerEntryKey, storageScope]);

    useEffect(() => {
        if (!readingProgressLoaded || handledReaderEntryRef.current === readerEntryKey) {
            return;
        }

        if (searchParams.get("highlightId") || isOverviewPassage || (passageId && segmentIdSet.has(passageId))) {
            handledReaderEntryRef.current = readerEntryKey;
            return;
        }

        if (!savedProgress) {
            if (!content.audio_url) {
                handledReaderEntryRef.current = readerEntryKey;
            }
            return;
        }

        handledReaderEntryRef.current = readerEntryKey;

        const completedSegmentIds = new Set(
            (savedProgress.completed ?? []).filter((segmentId) => segmentIdSet.has(segmentId))
        );
        const resumeSegment = content.segments.find((segment) => !completedSegmentIds.has(segment.id));

        if (!resumeSegment) {
            return;
        }

        const initialScrollY = window.scrollY;
        setExpandedSegmentId(resumeSegment.id);
        requestSegmentScroll(resumeSegment.id, initialScrollY, { focusAfterScroll: true });

        if (content.audio_url) {
            const segmentAudioStart = Math.max(0, resumeSegment.start_time_sec ?? 0);
            setInitialAudioTimeSec(segmentAudioStart);
            setAudioCurrentTimeSec(segmentAudioStart);
            latestAudioStateRef.current = { timeSec: segmentAudioStart, durationSec: 0 };
            setListened(null);
            setIsAudioFollowEnabled(true);
        }
    }, [
        passageId,
        isOverviewPassage,
        content.audio_url,
        content.id,
        content.segments,
        readingProgressLoaded,
        requestSegmentScroll,
        readerEntryKey,
        savedProgress,
        searchParams,
        segmentIdSet,
    ]);

    useEffect(() => {
        if (isResolvingOwner || typeof window === "undefined" || !content.audio_url) {
            return;
        }

        if (handledReaderEntryRef.current === readerEntryKey) {
            return;
        }

        if (hasSyncedAudioPosition) {
            return;
        }

        const hydratedResume = readScopedAudioResume(localStorage, storageScope, content.id);

        if (hydratedResume && hydratedResume.audioSource !== content.audio_url) {
            clearScopedAudioResume(localStorage, storageScope, content.id);
            setExpandedSegmentId(null);
            return;
        }

        const resumeTimeSec = hydratedResume?.currentTimeSec ?? 0;
        setInitialAudioTimeSec(resumeTimeSec);

        if (resumeTimeSec <= 0) {
            setExpandedSegmentId(null);
            return;
        }

        setHasSyncedAudioPosition(true);
        setAudioCurrentTimeSec(resumeTimeSec);
        latestAudioStateRef.current = { timeSec: resumeTimeSec, durationSec: 0 };
        lastPersistedAudioTimeRef.current = Math.floor(resumeTimeSec);

        const resumedSegmentId = findSegmentIdForPlaybackTime(content.segments, resumeTimeSec);
        setExpandedSegmentId(resumedSegmentId);
    }, [
        content.audio_url,
        content.id,
        content.segments,
        hasSyncedAudioPosition,
        isResolvingOwner,
        readerEntryKey,
        storageScope,
    ]);

    useEffect(() => {
        latestAudioStateRef.current.durationSec = audioDurationSec;
    }, [audioCurrentTimeSec, audioDurationSec]);

    useEffect(() => {
        if (popoverHighlightId && !popoverHighlight) {
            setPopoverHighlightId(null);
            setActiveHighlightPosition(null);
        }

        if (activeHighlightId && !highlights.some((highlight) => highlight.id === activeHighlightId)) {
            setActiveHighlightId(null);
        }
    }, [activeHighlightId, highlights, popoverHighlight, popoverHighlightId]);

    // Handle manual segment open
    const handleSegmentOpen = (segmentId: string, index: number) => {
        // Update max opened index
        setMaxSegmentIndex((prev) => Math.max(prev, index));
        handledReaderEntryRef.current = readerEntryKey;
        queueEdit(index);
    };

    // Handle explicit segment completion
    const handleSegmentComplete = (segmentId: string, index: number) => {
        if (!content.segments.every(segment => completedSegments.has(segment.id))
            && content.segments.every(segment => segment.id === segmentId || completedSegments.has(segment.id))) {
            setCelebrationRequest(celebrationScopeKey);
        }
        // Mark explicitly completed
        setCompletedSegments((prev) => {
            const next = new Set(prev);
            next.add(segmentId);
            return next;
        });
        setManuallyIncompleteSegments((prev) => {
            if (!prev.has(segmentId)) return prev;
            const next = new Set(prev);
            next.delete(segmentId);
            return next;
        });

        // Update max opened index just in case
        setMaxSegmentIndex((prev) => Math.max(prev, index));
        handledReaderEntryRef.current = readerEntryKey;
        queueEdit(index, segmentId, "complete");
    };

    const handleSegmentIncomplete = (segmentId: string, index: number) => {
        setCompletedSegments((prev) => {
            if (!prev.has(segmentId)) return prev;
            const next = new Set(prev);
            next.delete(segmentId);
            return next;
        });
        setManuallyIncompleteSegments((prev) => new Set(prev).add(segmentId));
        setMaxSegmentIndex((prev) => Math.max(prev, index));
        handledReaderEntryRef.current = readerEntryKey;
        queueEdit(index, segmentId, "incomplete");
    };

    const handleFinishReading = useCallback(() => {
        if (content.segments.length === 0) {
            return;
        }

        handledReaderEntryRef.current = readerEntryKey;
        suspendAudioFollow();
        const undo = { previous: progressSnapshot, edits: pendingEdits.current, submitted: false };
        finishUndo.current = undo;
        const finalCompletedSegments = new Set(segmentIds);
        const finalMaxSegmentIndex = segmentIds.length - 1;
        pendingEdits.current = {
            sections: new Map(segmentIds.map(id => [id, "complete"])),
            maxIndex: finalMaxSegmentIndex,
        };

        setCelebrationRequest(celebrationScopeKey);
        setCompletedSegments(finalCompletedSegments);
        setManuallyIncompleteSegments(new Set());
        setMaxSegmentIndex(finalMaxSegmentIndex);
        setExpandedSegmentId(null);
        setProgressChoiceDestination({ kind: "completion", afterCollapse: true, scopeKey: celebrationScopeKey });
        progressSnapshotRef.current = buildProgressSnapshot(finalCompletedSegments, finalMaxSegmentIndex, new Set());
        if (readingProgressLoaded) persistReadingProgress();
        else setHasPendingProgressSave(true);

        toast.success("Marked as finished", {
            action: {
                label: "Undo",
                onClick: () => {
                    if (finishUndo.current !== undo) return;
                    finishUndo.current = null;
                    setSaveRefused(false);
                    setCelebrationRequest(null);
                    setProgressChoiceDestination(null);
                    const prior = mergeProgress(undo.previous, segmentIdSet, null);
                    setCompletedSegments(prior.completed);
                    setManuallyIncompleteSegments(prior.incomplete);
                    setMaxSegmentIndex(prior.maxIndex);
                    progressSnapshotRef.current = undo.previous;
                    // Before submission, cancel only Finish. Keep earlier edits
                    // queued and never delete an account row we have not read.
                    pendingEdits.current = undo.submitted ? null : undo.edits;
                    setHasPendingProgressSave(Boolean(pendingEdits.current));
                    if (undo.submitted) {
                        if (undo.previous) saveReadingProgress(content.id, undo.previous);
                        else removeFromProgress(content.id);
                    }
                    toast.success("Reading progress restored");
                },
            },
        });
    }, [
        buildProgressSnapshot, celebrationScopeKey, content.id, content.segments.length,
        persistReadingProgress, progressSnapshot, readerEntryKey, readingProgressLoaded,
        removeFromProgress, saveReadingProgress, segmentIds, segmentIdSet, suspendAudioFollow,
    ]);

    const isBookCompleted = content.segments.length > 0 && content.segments.every(segment => completedSegments.has(segment.id));

    useEffect(() => {
        if (!progressChoiceDestination) return;

        if (progressChoiceDestination.kind === "segment") {
            requestSegmentScroll(progressChoiceDestination.segmentId, window.scrollY, { focusAfterScroll: true });
            setProgressChoiceDestination(null);
            return;
        }

        if (progressChoiceDestination.scopeKey && progressChoiceDestination.scopeKey !== celebrationScopeKey) {
            setProgressChoiceDestination(null);
            return;
        }

        if (!isBookCompleted || !completionRef.current) return;
        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        // Reduced-motion scrolling still waits for the accordion to collapse.
        const timeoutId = window.setTimeout(() => {
            const completion = completionRef.current;
            if (completion) {
                const top = completion.getBoundingClientRect().top;
                if ((top < 72 || top > window.innerHeight - 120)
                    && typeof completion.scrollIntoView === "function") {
                    completion.scrollIntoView({
                        block: "start",
                        behavior: reducedMotion ? "auto" : "smooth",
                    });
                }
                completion.focus({ preventScroll: true });
            }
            setProgressChoiceDestination(null);
        }, reducedMotion && !progressChoiceDestination.afterCollapse ? 0 : 320);
        return () => window.clearTimeout(timeoutId);
    }, [celebrationScopeKey, isBookCompleted, progressChoiceDestination, requestSegmentScroll]);

    useEffect(() => {
        setShowAuthorChat(false);
        setChatPassage(null);
    }, [content.id, isBookCompleted]);

    // Save progress on changes (debounced)
    useEffect(() => {
        if (!readingProgressLoaded || !hasPendingProgressSave) return;

        const timeoutId = window.setTimeout(() => {
            persistReadingProgress();
        }, 1000);

        return () => window.clearTimeout(timeoutId);
    }, [hasPendingProgressSave, persistReadingProgress, readingProgressLoaded]);

    useEffect(() => {
        if (typeof window === "undefined") {
            return;
        }

        // Do not flush on a callback identity change (including hydration).
        // On exit the provider journals unbased changes for explicit review.
        const flushPendingProgress = () => flushProgress.current();
        const resetProgress = (event: Event) => {
            if ((event as CustomEvent).detail?.scope !== storageScope) return;
            pendingEdits.current = null;
            finishUndo.current = null;
            progressSnapshotRef.current = null;
            setSaveRefused(false);
            setCompletedSegments(new Set());
            setManuallyIncompleteSegments(new Set());
            setMaxSegmentIndex(-1);
            setHasPendingProgressSave(false);
            setCelebrationRequest(null);
            setProgressChoiceDestination(null);
        };
        window.addEventListener("netflux_library_reset", resetProgress);
        window.addEventListener("pagehide", flushPendingProgress);
        return () => {
            flushPendingProgress();
            finishUndo.current = null;
            window.removeEventListener("pagehide", flushPendingProgress);
            window.removeEventListener("netflux_library_reset", resetProgress);
        };
    }, [storageScope]);

    useEffect(() => {
        if (!hasSyncedAudioPosition || !content.audio_url) {
            return;
        }

        persistAudioResume(audioCurrentTimeSec, audioDurationSec);
    }, [audioCurrentTimeSec, audioDurationSec, content.audio_url, hasSyncedAudioPosition, persistAudioResume]);

    useEffect(() => {
        if (typeof window === "undefined" || !content.audio_url || !hasSyncedAudioPosition) {
            return;
        }

        const flushAudioResume = () => {
            const { timeSec, durationSec } = latestAudioStateRef.current;
            persistAudioResume(timeSec, durationSec, true);
        };

        window.addEventListener("pagehide", flushAudioResume);
        return () => {
            flushAudioResume();
            window.removeEventListener("pagehide", flushAudioResume);
        };
    }, [content.audio_url, hasSyncedAudioPosition, persistAudioResume]);

    // ── Keyboard Shortcuts (Fullscreen) ──────────────────────────
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Don't trigger if user is typing in an input/textarea
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
                return;
            }

            if (e.key.toLowerCase() === "f") {
                e.preventDefault();
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch((err) => console.error(err));
                } else if (document.exitFullscreen) {
                    document.exitFullscreen();
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    useEffect(() => {
        if (!isReaderInteractionDesktop || !popoverHighlightId || isPopoverHovered) {
            return;
        }

        const handleScroll = () => {
            setPopoverHighlightId(null);
            setActiveHighlightPosition(null);
        };

        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, [popoverHighlightId, isReaderInteractionDesktop, isPopoverHovered]);

    useEffect(() => {
        return () => {
            if (spotlightTimeoutRef.current !== null) {
                window.clearTimeout(spotlightTimeoutRef.current);
            }
            document
                .querySelectorAll<HTMLElement>('mark[data-highlight-spotlight="true"]')
                .forEach((mark) => mark.removeAttribute("data-highlight-spotlight"));
        };
    }, []);

    useEffect(() => {
        if (!searchParams.get("highlightId")) {
            handledUrlHighlightRef.current = null;
        }
    }, [searchParams]);

    const clearPopoverCloseTimeout = useCallback(() => {
        if (popoverCloseTimeoutRef.current !== null) {
            window.clearTimeout(popoverCloseTimeoutRef.current);
            popoverCloseTimeoutRef.current = null;
        }
    }, []);

    const closeActiveHighlight = useCallback(() => {
        clearPopoverCloseTimeout();
        setPopoverHighlightId(null);
        setActiveHighlightPosition(null);
        setIsPopoverHovered(false);
    }, [clearPopoverCloseTimeout]);

    const dismissReadOnlyHighlight = useCallback(() => {
        const trigger = highlightTriggerRef.current;
        closeActiveHighlight();
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }, [closeActiveHighlight]);

    const schedulePreviewClose = useCallback(() => {
        if (popoverMode !== "preview") return;

        clearPopoverCloseTimeout();
        popoverCloseTimeoutRef.current = window.setTimeout(() => {
            if (popoverModeRef.current === "preview") closeActiveHighlight();
        }, 150);
    }, [clearPopoverCloseTimeout, closeActiveHighlight, popoverMode]);

    useEffect(() => () => clearPopoverCloseTimeout(), [clearPopoverCloseTimeout]);

    const applyHighlightSpotlight = (highlightId: string, marks: HTMLElement[]) => {
        if (spotlightTimeoutRef.current !== null) {
            window.clearTimeout(spotlightTimeoutRef.current);
        }

        document
            .querySelectorAll<HTMLElement>('mark[data-highlight-spotlight="true"]')
            .forEach((mark) => mark.removeAttribute("data-highlight-spotlight"));

        marks.forEach((mark) => mark.setAttribute("data-highlight-spotlight", "true"));

        spotlightTimeoutRef.current = window.setTimeout(() => {
            document
                .querySelectorAll<HTMLElement>(`mark[data-id="${highlightId}"][data-highlight-spotlight="true"]`)
                .forEach((mark) => mark.removeAttribute("data-highlight-spotlight"));
        }, 1800);
    };

    const waitForSegmentExpansion = useCallback(async (segmentId: string) => {
        const segmentSelector = `[data-reader-segment-id="${escapeAttributeSelector(segmentId)}"]`;

        for (let attempt = 0; attempt < 12; attempt += 1) {
            const segmentEl = document.querySelector<HTMLElement>(segmentSelector);
            const panelEl = segmentEl?.querySelector<HTMLElement>('[data-reader-segment-panel="true"]');
            const isExpanded = segmentEl?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');

            if (panelEl && isExpanded) {
                if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
                await new Promise<void>((resolve) => {
                    let didResolve = false;
                    let timeoutId: number | null = null;

                    const finish = () => {
                        if (didResolve) return;
                        didResolve = true;
                        panelEl.removeEventListener("transitionend", handleTransitionEnd);
                        if (timeoutId !== null) {
                            window.clearTimeout(timeoutId);
                        }
                        resolve();
                    };

                    const handleTransitionEnd = (event: TransitionEvent) => {
                        if (event.target === panelEl) {
                            finish();
                        }
                    };

                    panelEl.addEventListener("transitionend", handleTransitionEnd);
                    timeoutId = window.setTimeout(finish, 380);
                });
                return;
            }

            await wait(80);
        }
    }, []);

    const waitForHighlightMarks = useCallback(async (highlightId: string, segmentId?: string | null): Promise<HTMLElement[]> => {
        const highlightSelector = `mark[data-id="${escapeAttributeSelector(highlightId)}"]`;
        const selector = segmentId
            ? `[data-reader-segment-id="${escapeAttributeSelector(segmentId)}"] ${highlightSelector}`
            : highlightSelector;

        for (let attempt = 0; attempt < 12; attempt += 1) {
            const marks = Array.from(
                document.querySelectorAll<HTMLElement>(selector)
            );

            if (marks.length > 0) {
                return marks;
            }

            await new Promise((resolve) => window.setTimeout(resolve, 80));
        }

        return [];
    }, []);

    const scrollSegmentTopIntoView = useCallback((segmentId: string) => {
        const segmentEl = document.querySelector<HTMLElement>(
            `[data-reader-segment-id="${escapeAttributeSelector(segmentId)}"]`
        );
        if (!segmentEl) return false;
        const top = segmentEl.getBoundingClientRect().top + window.scrollY - 100;
        const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? "auto" : "smooth" });
        return true;
    }, []);

    useEffect(() => {
        if (!readingProgressLoaded || destinationId || !passageId || (!isOverviewPassage && !segmentIdSet.has(passageId))) return;
        let cancelled = false;
        let timer: number | undefined;
        suspendAudioFollow();
        if (!isOverviewPassage) setExpandedSegmentId(passageId);
        const ready = isOverviewPassage ? Promise.resolve() : waitForSegmentExpansion(passageId);
        void ready.then(() => {
            if (cancelled) return;
            const body = document.querySelector<HTMLElement>(isOverviewPassage
                ? "[data-reader-overview]"
                : `[data-segment-id="${escapeAttributeSelector(passageId)}"]`);
            const range = body && findSearchPassageRange(body, passageMatch, linkedPassage?.anchorStart);
            if (!range) {
                if (isOverviewPassage) body?.scrollIntoView({ block: "center" });
                else scrollSegmentTopIntoView(passageId);
                return;
            }
            window.scrollTo({ top: Math.max(0, range.getBoundingClientRect().top + window.scrollY - 100), behavior: "instant" });
            if (typeof Highlight !== "undefined" && CSS.highlights) {
                CSS.highlights.set("search-passage", new Highlight(range));
                timer = window.setTimeout(() => CSS.highlights.delete("search-passage"), 4000);
            }
        });
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
            window.CSS?.highlights?.delete("search-passage");
        };
    }, [destinationId, isOverviewPassage, passageId, passageMatch, linkedPassage?.anchorStart, readingProgressLoaded, scrollSegmentTopIntoView, waitForSegmentExpansion, segmentIdSet, storageScope, suspendAudioFollow]);

    const handleHighlightJump = useCallback(async (
        highlightId: string,
        options: { target?: "highlight" | "segment"; preserveVisible?: boolean; isCurrent?: () => boolean } = {}
    ) => {
        const highlight = highlights.find((item) => item.id === highlightId);
        if (!highlight || options.isCurrent?.() === false) return false;

        suspendAudioFollow();
        setActiveHighlightId(highlightId);
        setPopoverHighlightId(null);
        setActiveHighlightPosition(null);
        setIsPopoverHovered(false);

        const targetSegmentId = highlight.segment_id;
        const shouldWaitForExpansion = Boolean(targetSegmentId && expandedSegmentId !== targetSegmentId);

        if (highlight.segment_id) {
            setExpandedSegmentId(highlight.segment_id);
        }

        if (targetSegmentId && shouldWaitForExpansion) {
            await waitForSegmentExpansion(targetSegmentId);
        }

        if (options.isCurrent?.() === false) return false;
        const marks = await waitForHighlightMarks(highlightId, targetSegmentId);
        if (options.isCurrent?.() === false) return false;
        // Keep the heading for nearby desktop highlights, but never land a
        // reader at the top of a long section with the target below the fold.
        const segment = options.target === "segment" && targetSegmentId
            ? document.querySelector<HTMLElement>(`[data-reader-segment-id="${escapeAttributeSelector(targetSegmentId)}"]`)
            : null;
        const fits = segment && marks.length > 0 &&
            marks[marks.length - 1].getBoundingClientRect().bottom - segment.getBoundingClientRect().top < window.innerHeight - 156;
        const didScrollToSegment = fits && targetSegmentId && scrollSegmentTopIntoView(targetSegmentId);

        if (options.preserveVisible) {
            // Let drawer scroll-lock cleanup and focus restoration finish before measuring.
            await new Promise<void>(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
        }

        if (options.isCurrent?.() === false) return false;
        const headerBottom = document.querySelector('[data-testid="mobile-header"]')?.getBoundingClientRect().bottom ?? 0;
        const opener = document.querySelector('[aria-label="Open notes drawer"]')?.getBoundingClientRect();
        const alreadyVisible = options.preserveVisible && marks.length > 0 && marks.every(mark => {
            const rects = Array.from(mark.getClientRects());
            return rects.length > 0 && rects.every(rect =>
                rect.top >= Math.max(16, headerBottom) && rect.bottom <= window.innerHeight - 16
                && (!opener || rect.right <= opener.left || rect.left >= opener.right || rect.bottom <= opener.top || rect.top >= opener.bottom)
            );
        });
        if (!didScrollToSegment && !alreadyVisible && marks.length > 0) {
            const [firstMark] = marks;
            const top = firstMark.getBoundingClientRect().top + window.scrollY - 120;
            const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
            window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? "auto" : "smooth" });
        }

        if (marks.length > 0) {
            applyHighlightSpotlight(highlightId, marks);
        }
        return marks.length > 0;
    }, [expandedSegmentId, highlights, scrollSegmentTopIntoView, waitForHighlightMarks, waitForSegmentExpansion, suspendAudioFollow]);

    useEffect(() => {
        if (!destinationId || !destination.isSuccess || !destination.data
            || handledUrlHighlightRef.current === destinationKey) return;
        const highlight = destination.data;
        handledUrlHighlightRef.current = destinationKey;
        setDestinationStatus({ key: destinationKey, state: "locating" });
        if (!highlight.segment_id || !content.segments.some(segment => segment.id === highlight.segment_id)) {
            setDestinationStatus({ key: destinationKey, state: "unmatched" });
            return;
        }
        void handleHighlightJump(destinationId, { isCurrent: () => currentDestinationRef.current === destinationKey })
            .then(found => {
                if (currentDestinationRef.current === destinationKey) setDestinationStatus({ key: destinationKey, state: found ? "located" : "unmatched" });
            });
        // Keep highlightId in the URL. The handled key prevents refetches and reading from re-scrolling.
    }, [destinationId, destinationKey, destination.isSuccess, destination.data, content.segments, handleHighlightJump]);

    useEffect(() => {
        if (
            !isAudioFollowEnabled
            || selectingPassage
            || !hasSyncedAudioPosition
            || !activeNarrationSegmentId
            || expandedSegmentId === activeNarrationSegmentId
        ) {
            return;
        }

        const initialScrollY = window.scrollY;
        setExpandedSegmentId(activeNarrationSegmentId);
        requestSegmentScroll(activeNarrationSegmentId, initialScrollY);
    }, [activeNarrationSegmentId, expandedSegmentId, hasSyncedAudioPosition, isAudioFollowEnabled, requestSegmentScroll, selectingPassage]);

    useEffect(() => {
        if (!listened || creditedInterval.current === listened) return;
        creditedInterval.current = listened;
        const passed = new Set(findCompletedSegmentIdsForPlaybackTime(content.segments, listened.to, listened));
        if (!passed.size) return;
        const next = new Set(completedSegments);
        let furthest = -1;
        for (const [index, segment] of content.segments.entries()) {
            const id = segment.id;
            if (next.has(id) || manuallyIncompleteSegments.has(id)) continue;
            if (!passed.has(id)) continue;
            next.add(id);
            furthest = index;
            queueEdit(index, id, "listened");
        }
        if (furthest < 0) return;
        if (next.size === content.segments.length) setCelebrationRequest(celebrationScopeKey);
        setCompletedSegments(next);
        setMaxSegmentIndex(previous => Math.max(previous, furthest));
    }, [celebrationScopeKey, completedSegments, content.segments, listened, manuallyIncompleteSegments, queueEdit]);

    return (
        <div className={`min-h-screen bg-background font-sans text-foreground transition-colors duration-300 reader-${readerTheme} reader-font-${fontFamily} reader-spacing-${lineHeight}`}>
            {popoverPortalHost && createPortal(
                <div ref={setPopoverPortalEl} className={`font-sans text-foreground reader-${readerTheme} reader-font-${fontFamily} reader-spacing-${lineHeight}`} />,
                popoverPortalHost
            )}
            <div
                className={cn(
                    "max-w-3xl mx-auto px-5 sm:px-6 pt-8 transition-[padding-bottom] duration-300 sm:pt-12",
                    isAudioMiniPlayerVisible
                        ? "reader-audio-content-clearance"
                        : "pb-8 sm:pb-8 lg:pb-24"
                )}
                style={{
                    "--reader-audio-viewport-bottom": `${audioMiniPlayerBottomInset}px`,
                } as React.CSSProperties}
            >
                {archiveVersionNotice}
                {/* Hero Header */}
                <ReaderHeroHeader
                    contentId={content.id}
                    title={content.title}
                    author={content.author}
                    type={content.type}
                    coverImageUrl={content.cover_image_url}
                    audioUrl={content.audio_url}
                    durationSeconds={content.duration_seconds}
                    segmentsTotal={content.segments.length}
                    segmentsCompleted={completedSegments.size}
                    readerTheme={readerTheme}
                    showResumeAudioFollow={hasSyncedAudioPosition && !isAudioFollowEnabled && Boolean(activeNarrationSegmentId)}
                    isNotesDrawerOpen={isNotesDrawerOpen}
                    onMiniPlayerVisibilityChange={setIsAudioMiniPlayerVisible}
                    onMiniPlayerBottomInsetChange={setAudioMiniPlayerBottomInset}
                    onResumeAudioFollow={resumeAudioFollow}
                    initialAudioTimeSec={initialAudioTimeSec}
                    onAudioTimeChange={handleAudioTimeChange}
                    onAudioPlaybackStateChange={handleAudioPlaybackStateChange}
                    onAudioPlaybackStarted={handleAudioPlaybackStarted}
                />

                <ReaderSyncStatus itemId={content.id} hasProgress={Boolean(savedProgress)}
                    saveQueued={hasPendingProgressSave} retrySave={saveRefused ? persistReadingProgress : undefined} />

                <GuestProgressChoice
                    contentId={content.id}
                    segmentIds={segmentIds}
                    reflectionPending={searchParams.get(REFLECTION_RESUME_PARAM) === "1"}
                    onProgressChosen={handleProgressChosen}
                />

                {content.seriesContext && (
                    <div className="mb-5 space-y-3">
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
                            <div className="min-w-0">
                                <p className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                                    Part {content.seriesContext.currentOrder} of {content.seriesContext.totalItems} in {content.seriesContext.series.title}
                                </p>
                            </div>

                            <Link
                                href={`/series/${content.seriesContext.series.slug}`}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
                            >
                                <List className="size-3" />
                                View all parts
                            </Link>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                            {content.seriesContext.previousItem ? (
                                <Link
                                    href={buildCanonicalReadPath(
                                        content.seriesContext.previousItem.id,
                                        content.seriesContext.previousItem.title
                                    )}
                                    className="flex min-h-12 w-full min-w-0 items-center justify-between overflow-hidden rounded-2xl border border-border/50 bg-background/55 px-3 py-2 transition-colors hover:border-primary/35 hover:bg-accent/25"
                                >
                                    <div className="min-w-0 flex-1 pr-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                                            Previous
                                        </p>
                                        <p className="truncate text-sm font-medium text-foreground">
                                            {content.seriesContext.previousItem.title}
                                        </p>
                                    </div>
                                    <ArrowLeft className="size-4 flex-shrink-0 text-muted-foreground" />
                                </Link>
                            ) : (
                                <div className="flex min-h-12 w-full min-w-0 items-center rounded-2xl border border-dashed border-border/45 px-3 py-2 text-sm text-muted-foreground/85">
                                    Start of the series
                                </div>
                            )}

                            {content.seriesContext.nextItem ? (
                                <Link
                                    href={buildCanonicalReadPath(
                                        content.seriesContext.nextItem.id,
                                        content.seriesContext.nextItem.title
                                    )}
                                    className="flex min-h-12 w-full min-w-0 items-center justify-between overflow-hidden rounded-2xl border border-primary/15 bg-primary/[0.07] px-3 py-2 transition-colors hover:border-primary/30 hover:bg-primary/[0.1]"
                                >
                                    <div className="min-w-0 flex-1 pr-3">
                                        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                                            Next up
                                        </p>
                                        <p className="truncate text-sm font-medium text-foreground">
                                            {content.seriesContext.nextItem.title}
                                        </p>
                                    </div>
                                    <ArrowRight className="size-4 flex-shrink-0 text-primary" />
                                </Link>
                            ) : (
                                <div className="flex min-h-12 w-full min-w-0 items-center rounded-2xl border border-dashed border-border/45 px-3 py-2 text-sm text-muted-foreground/85">
                                    End of the series
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Big Idea - Context before segments */}
                {quickMode?.big_idea && (
                    <div className="bg-card/40 rounded-xl p-6 sm:p-8 border border-border/40 mb-8">
                        <h2 className="text-sm font-bold text-primary uppercase tracking-[0.2em] mb-3">
                            The Big Idea
                        </h2>
                        <div data-reader-overview className={`reader-size-${fontSize} reading-copy reading-copy-default font-medium`}>
                            {quickMode.big_idea}
                        </div>
                    </div>
                )}

                {earlierVersionNotice}

                {destinationId && (destination.isError || (destination.isSuccess && !destination.data) || destinationState === "unmatched") && (
                    <div role="alert" className="mb-6 rounded-xl border border-border bg-card p-4 text-sm">
                        <p>{destination.isError ? "Could not load this saved passage. Please retry."
                            : !destination.data ? "This saved passage was deleted or is no longer accessible."
                            : "Saved passage could not be located. Your saved note is still available in Notes."}</p>
                        {destination.isError && <button type="button" onClick={() => { void destination.refetch(); }} className="mt-2 underline">Retry saved passage</button>}
                        <Link href="/notes" className="ml-3 underline">Open Notes</Link>
                    </div>
                )}
                {insightId && readingProgressLoaded && !linked.loading && !insight &&
                    <p role="status" className="mb-4 text-sm">This saved insight is unavailable. Check your account or return to Notes.</p>}
                {destinationId && destination.requiresSignIn && <p role="status" className="mb-4 text-sm">Sign in to open this saved passage. <Link href={`/login?next=${encodeURIComponent(`/read/${content.id}?highlightId=${destinationId}`)}`} className="underline">Sign in</Link></p>}
                {destinationId && !destination.requiresSignIn && destination.isPending && <p role="status" className="mb-4 text-sm text-muted-foreground">Locating saved passage…</p>}

                {/* Accordion Sections */}
                <SegmentAccordion
                    segments={content.segments}
                    completedSegments={completedSegments}
                    onSegmentOpen={handleSegmentOpen}
                    onSegmentComplete={handleSegmentComplete}
                    onSegmentIncomplete={handleSegmentIncomplete}
                    onFinishReading={handleFinishReading}
                    onSentenceTap={holdCurrentPlayback}
                    highlights={highlights}
                    expandedSegmentId={expandedSegmentId}
                    onExpandedSegmentChange={handleExpandedSegmentChange}
                    scrollRequest={segmentScrollRequest}
                    activeNarratedSegmentId={activeNarratedSegmentId}
                    onHighlightActivate={(highlightId, position, trigger) => {
                        holdCurrentPlayback?.();
                        clearPopoverCloseTimeout();
                        highlightTriggerRef.current = trigger;
                        setActiveHighlightId(highlightId);
                        if (isReaderInteractionDesktop) {
                            setPopoverHighlightId(highlightId);
                            setActiveHighlightPosition(position);
                            setPopoverMode("full");
                            return;
                        }

                        setPopoverHighlightId(null);
                        setActiveHighlightPosition(null);
                        setIsPopoverHovered(false);
                        setIsNotesDrawerOpen(true);
                    }}
                    onHighlightPreview={(highlightId, position) => {
                        if (popoverHighlightId === highlightId && popoverMode === "full") return;
                        const highlight = highlights.find((item) => item.id === highlightId);
                        if (!highlight?.note_body?.trim()) {
                            schedulePreviewClose();
                            return;
                        }

                        clearPopoverCloseTimeout();
                        setPopoverHighlightId(highlightId);
                        setActiveHighlightPosition(position);
                        setPopoverMode("preview");
                    }}
                    onHighlightPreviewEnd={schedulePreviewClose}
                />

                {!isBookCompleted && (
                    <div className="mt-8 rounded-2xl border border-border/60 bg-card/60 p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                                <div className="flex items-center gap-3">
                                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                                        <MessageCircleQuestion className="size-5" />
                                    </div>
                                    <div>
                                        <h2 className="text-base font-semibold text-foreground">
                                            {content.chatSpeaker === null ? "Discuss the ideas" : `Ask ${content.chatSpeaker ?? authorName}`}
                                        </h2>
                                        <p className="text-sm text-muted-foreground">
                                            Jump into the ideas before you finish the whole summary.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAuthorChat(true)}
                                className="app-focus inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                            >
                                Discuss ideas
                            </button>
                        </div>
                    </div>
                )}

                {/* Completion Card or Content Feedback */}
                {isBookCompleted ? (
                    <div ref={completionRef} className="scroll-mt-24" role="region" aria-label="Reading complete" tabIndex={-1}>
                        <CompletionCard
                    contentRevision={content.reading_revision}
                            contentId={content.id}
                            title={content.title}
                            author={content.author}
                            chatSpeaker={content.chatSpeaker}
                            segmentCount={content.segments.length}
                            readerTheme={readerTheme}
                            celebrationRequested={celebrationRequest === celebrationScopeKey}
                            onCelebrationConsumed={consumeCelebration}
                        />
                    </div>
                ) : (
                    <ContentFeedback contentId={content.id} />
                )}
            </div>

            {/* Floating elements — rendered OUTSIDE the content wrapper so position:fixed works correctly */}
            <TextSelectionToolbar
                key={`selection:${content.id}`}
                dismissRef={clearPassage}
                onSelecting={holdCurrentPlayback ? handleSelecting : undefined}
                onPassageSelected={holdCurrentPlayback}
                mobile={!isReaderInteractionDesktop}
                readerTheme={readerTheme}
                onAsk={askPassage}
                contentRevision={content.reading_revision}
                contentItemId={content.id}
                contentTitle={content.title}
                sections={sectionMeta}
            />
            <NotesDrawer
                key={`notes:${content.id}`}
                contentId={content.id}
                contentTitle={content.title}
                isOpen={isNotesDrawerOpen}
                onOpenChange={changeNotesDrawer}
                highlights={highlights}
                isLoading={highlightsLoading}
                hasError={Boolean(highlightsError)}
                sections={sectionMeta}
                activeHighlightId={activeHighlightId}
                isAudioMiniPlayerVisible={isAudioMiniPlayerVisible}
                onHighlightJump={async (highlightId) => {
                    return handleHighlightJump(highlightId, {
                        target: isReaderInteractionDesktop ? "segment" : "highlight",
                        preserveVisible: !isReaderInteractionDesktop,
                    });
                }}
            />
            {isReaderInteractionDesktop && popoverHighlight && activeHighlightPosition && popoverPortalEl && (
                <HighlightPopover
                    highlightId={popoverHighlight.id}
                    contentItemId={content.id}
                    noteBody={popoverHighlight.note_body}
                    highlightedText={popoverHighlight.highlighted_text}
                    currentColor={popoverHighlight.color || "yellow"}
                    position={activeHighlightPosition}
                    portalContainer={popoverPortalEl}
                    variant={popoverMode}
                    createdAt={popoverHighlight.created_at || undefined}
                    onClose={closeActiveHighlight}
                    onEscape={dismissReadOnlyHighlight}
                    onMouseEnter={() => {
                        clearPopoverCloseTimeout();
                        setIsPopoverHovered(true);
                    }}
                    onMouseLeave={() => {
                        setIsPopoverHovered(false);
                        schedulePreviewClose();
                    }}
                />
            )}
            {(showAuthorChat || discussInsight) && (
                <AuthorChat
                    contentRevision={content.reading_revision}
                    initialInsight={discussInsight ? insight : undefined}
                    passage={discussInsight ? linkedPassage : chatPassage}
                    restoreFocusRef={chatPassage && !discussInsight ? passageReturnRef : undefined}
                    contentId={content.id}
                    authorName={authorName}
                    chatSpeaker={content.chatSpeaker}
                    contentTitle={content.title}
                    hasCompletedReading={isBookCompleted}
                    readerTheme={readerTheme}
                    onClose={() => {
                        setShowAuthorChat(false);
                        setChatPassage(null);
                        if (discussInsight) {
                            const url = new URL(window.location.href);
                            url.searchParams.delete("discuss");
                            // Next copies its router state and updates useSearchParams on external writes.
                            window.history.replaceState(null, "", url);
                        }
                    }}
                />
            )}
            {(searchParams.get(REFLECTION_RESUME_PARAM) === "1" || searchParams.get("reflection") === "1") && (
                <ReturnedReflection
                    contentRevision={content.reading_revision}
                    contentId={content.id}
                    contentTitle={content.title}
                    readerTheme={readerTheme}
                />
            )}
        </div>
    );
}
