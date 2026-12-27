import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReaderView } from '@/components/reader/ReaderView';
import { AudioPlayer } from '@/components/reader/AudioPlayer';
import { vi } from 'vitest';
import type { ContentItemWithSegments } from '@/types/domain';
import * as progressModule from '@/hooks/useReadingProgress';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { audioResumeKey, progressKey } from '@/lib/local-user-storage';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Suspense, useState } from 'react';

const {
    completionSuspension,
    localStorageState,
    notesDrawerSpy,
    progressState,
    readerHeroHeaderSpy,
    removeFromProgressMock,
    routerReplaceMock,
    saveReadingProgressMock,
    searchParamsState,
    segmentAccordionSpy,
    storageScopeState,
    highlightsState,
    useHighlightsSpy,
    resolvedTargetState,
    realAccordionState,
    realAudioState,
    syncFromCloudMock,
    toastSuccessMock,
} = vi.hoisted(() => ({
    completionSuspension: { promise: null as Promise<void> | null },
    localStorageState: new Map<string, string>(),
    notesDrawerSpy: vi.fn(),
    progressState: {
        isLoaded: true,
        value: null as { completed?: string[]; manuallyIncomplete?: string[]; maxSegmentIndex?: number; lastSegmentIndex?: number; isCompleted?: boolean } | null,
    },
    readerHeroHeaderSpy: vi.fn(),
    removeFromProgressMock: vi.fn(),
    routerReplaceMock: vi.fn(),
    saveReadingProgressMock: vi.fn(),
    searchParamsState: { value: '' },
    segmentAccordionSpy: vi.fn(),
    storageScopeState: { value: 'guest' },
    highlightsState: {
        value: [] as Array<{
            id: string;
            user_id: string;
            content_item_id: string;
            segment_id: string | null;
            highlighted_text: string;
            note_body: string | null;
            color: string | null;
            anchor_start: number | null;
            anchor_end: number | null;
            created_at: string | null;
            updated_at: string | null;
            content_item: null;
            segment: null;
        }>,
    },
    useHighlightsSpy: vi.fn(),
    realAccordionState: { value: false },
    realAudioState: { value: false },
    resolvedTargetState: { data: undefined as Record<string, unknown> | null | undefined, error: false },
    syncFromCloudMock: vi.fn(),
    toastSuccessMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
    usePathname: () => '/read/test-item-1',
    useRouter: () => ({ replace: routerReplaceMock }),
    useSearchParams: () => new URLSearchParams(searchParamsState.value),
}));

vi.mock('next/link', () => ({
    default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
        <a href={href} className={className}>
            {children}
        </a>
    ),
}));

vi.mock('sonner', () => ({
    toast: {
        success: toastSuccessMock, dismiss: vi.fn(), error: vi.fn(),
    },
}));

// Mock child components to isolate ReaderView testing
vi.mock('@/components/reader/ReaderHeroHeader', () => ({
    ReaderHeroHeader: (props: any) => {
        readerHeroHeaderSpy(props);
        if (realAudioState.value) return (
            <AudioPlayer
                src={props.audioUrl}
                initialTimeSec={props.initialAudioTimeSec}
                onTimeChange={props.onAudioTimeChange}
                onPlaybackStateChange={props.onAudioPlaybackStateChange}
                onPlaybackStarted={props.onAudioPlaybackStarted}
            />
        );
        return (
            <div data-testid="mock-hero-header">
                <button
                    data-testid="sync-audio-seg-1"
                    onClick={() => {
                        props.onAudioPlaybackStateChange?.(true);
                        props.onAudioTimeChange?.(5, { durationSec: 90, playedFromSec: 0, isEnded: false });
                    }}
                />
                <button
                    data-testid="sync-audio-seg-2"
                    onClick={() => {
                        props.onAudioPlaybackStateChange?.(true);
                        props.onAudioTimeChange?.(35, { durationSec: 90, playedFromSec: 0, isEnded: false });
                    }}
                />
                <button
                    data-testid="sync-audio-seg-3"
                    onClick={() => {
                        props.onAudioPlaybackStateChange?.(true);
                        props.onAudioTimeChange?.(65, { durationSec: 90, playedFromSec: 0, isEnded: false });
                    }}
                />
                <button
                    data-testid="sync-audio-ended"
                    onClick={() => {
                        props.onAudioPlaybackStateChange?.(false);
                        props.onAudioTimeChange?.(90, { durationSec: 90, playedFromSec: 0, isEnded: true });
                    }}
                />
                <button
                    data-testid="sync-audio-ended-short"
                    onClick={() => {
                        props.onAudioPlaybackStateChange?.(false);
                        props.onAudioTimeChange?.(89.4, { durationSec: 90, playedFromSec: 0, isEnded: true });
                    }}
                />
                <button data-testid="pause-audio" onClick={() => props.onAudioPlaybackStateChange?.(false)} />
                <button data-testid="start-audio" onClick={() => props.onAudioPlaybackStarted?.(0)} />
                <button data-testid="resume-audio-follow" onClick={() => props.onResumeAudioFollow?.()} />
            </div>
        );
    }
}));

vi.mock('@/components/reader/SegmentAccordion', async (importOriginal) => {
    const { SegmentAccordion: ActualAccordion } = await importOriginal<typeof import('@/components/reader/SegmentAccordion')>();
    return {
        SegmentAccordion: (props: any) => {
            segmentAccordionSpy(props);
            if (realAccordionState.value) return <ActualAccordion {...props} />;
            return (
                <div>
                    <div data-testid="mock-segment-accordion">{props.expandedSegmentId ?? 'none'}</div>
                    <div data-testid="mock-active-audio-segment">{props.activeNarratedSegmentId ?? 'none'}</div>
                    {props.segments?.map((segment: { id: string }) => (
                        <div key={segment.id} data-reader-segment-id={segment.id}>
                            <button aria-expanded={props.expandedSegmentId === segment.id} />
                            <div data-reader-segment-panel="true">
                                {props.highlights
                                    ?.filter((highlight: { segment_id: string | null }) => highlight.segment_id === segment.id)
                                    .map((highlight: { id: string; highlighted_text: string }) => (
                                        <mark key={highlight.id} data-id={highlight.id}>
                                            {highlight.highlighted_text}
                                        </mark>
                                    ))}
                            </div>
                        </div>
                    ))}
                    <button
                        data-testid="manual-open-seg-1"
                        onClick={() => {
                            props.onExpandedSegmentChange?.('seg-1');
                            props.onSegmentOpen?.('seg-1', 0);
                        }}
                    />
                    <button
                        data-testid="manual-open-seg-2"
                        onClick={() => {
                            props.onExpandedSegmentChange?.('seg-2');
                            props.onSegmentOpen?.('seg-2', 1);
                        }}
                    />
                    <button
                        data-testid="manual-complete-seg-1"
                        onClick={() => props.onSegmentComplete?.('seg-1', 0)}
                    />
                    <button
                        data-testid="manual-complete-seg-2"
                        onClick={() => props.onSegmentComplete?.('seg-2', 1)}
                    />
                    <button
                        data-testid="manual-incomplete-seg-1"
                        onClick={() => props.onSegmentIncomplete?.('seg-1', 0)}
                    />
                    <button
                        data-testid="activate-highlight"
                        onClick={() => props.onHighlightActivate?.('highlight-1', {
                            top: 12,
                            left: 34,
                            width: 56,
                            height: 18,
                        })}
                    />
                    <button
                        data-testid="finish-reading"
                        onClick={() => props.onFinishReading?.()}
                    />
                </div>
            );
        }
    };
});

vi.mock('@/components/reader/NotesDrawer', () => ({
    NotesDrawer: (props: any) => {
        notesDrawerSpy(props);
        return <div data-testid="mock-notes-drawer">{props.isOpen ? 'open' : 'closed'}</div>;
    }
}));

vi.mock('@/components/reader/HighlightPopover', () => ({
    HighlightPopover: ({ variant, onEscape }: { variant: string; onEscape: () => void }) => <div data-testid="floating-highlight-mode">{variant}<button onClick={onEscape}>Dismiss read-only note</button></div>,
}));

vi.mock('@/components/reader/TextSelectionToolbar', () => ({
    TextSelectionToolbar: (props: { onSelecting?: (value: boolean) => void, onPassageSelected?: () => void }) =>
        <div data-testid="mock-text-toolbar"
            onPointerDown={() => props.onSelecting?.(true)}
            onPointerCancel={() => props.onSelecting?.(false)}
            onPointerUp={() => { props.onPassageSelected?.(); props.onSelecting?.(false); }} />
}));

vi.mock('@/components/reader/MobileSelectionActions', () => ({
    MobileSelectionActions: () => <div data-testid="mock-mobile-selection-actions" />
}));

vi.mock('@/components/ui/ContentFeedback', () => ({
    ContentFeedback: () => <div data-testid="mock-content-feedback" />
}));

vi.mock('@/components/reader/CompletionCard', () => ({
    CompletionCard: (props: { celebrationRequested?: boolean; onCelebrationConsumed?: () => void }) => {
        if (completionSuspension.promise) throw completionSuspension.promise;
        return <div data-testid="mock-completion-card" data-celebrate={String(props.celebrationRequested)}>
            <button data-testid="consume-celebration" onClick={props.onCelebrationConsumed} />
        </div>;
    }
}));

vi.mock('@/components/reader/GuestProgressChoice', () => ({
    GuestProgressChoice: (props: any) => {
        const [dismissed, setDismissed] = useState(false);
        if (dismissed) return null;
        return (
            <div>
                <button data-testid="choose-partial-progress" onClick={() => {
                    setDismissed(true);
                    props.onProgressChosen?.({
                        itemId: props.contentId,
                        completed: ['seg-1'],
                        lastSegmentIndex: 0,
                        lastReadAt: '2026-10-03T00:00:00.000Z',
                        isCompleted: false,
                    });
                }} />
                <button data-testid="choose-complete-progress" onClick={() => {
                    setDismissed(true);
                    props.onProgressChosen?.({
                        itemId: props.contentId,
                        completed: ['seg-1', 'seg-2'],
                        lastSegmentIndex: 1,
                        lastReadAt: '2026-10-03T00:00:00.000Z',
                        isCompleted: true,
                    });
                }} />
            </div>
        );
    },
}));

vi.mock('@/components/reader/AuthorChat', () => ({
    AuthorChat: (props: any) => (
        <div data-testid="mock-author-chat">
            <div>{props.authorName}</div>
            <div>{props.hasCompletedReading ? 'completed-chat' : 'in-progress-chat'}</div>
            <button data-testid="close-author-chat" onClick={props.onClose} />
        </div>
    ),
}));

const { fetchLibrary, commitProgress } = vi.hoisted(() => ({
    fetchLibrary: vi.fn(), commitProgress: vi.fn(),
}));
vi.mock('@/hooks/useAuthUser', () => {
    const user = { id: '11111111-1111-4111-8111-111111111111' };
    return { useAuthUser: () => user };
});
vi.mock('@/lib/live-library-client', () => ({ fetchLibraryForHydration: fetchLibrary }));
vi.mock('@/lib/user-library-mutation-client', () => ({ commitUserLibraryMutation: commitProgress }));

vi.mock('@/hooks/useReadingProgress', () => ({
    useReadingProgress: () => ({
        saveReadingProgress: saveReadingProgressMock,
        removeFromProgress: removeFromProgressMock,
        getProgress: vi.fn(() => progressState.value),
        getItemSyncStatus: vi.fn(() => 'guest'),
        recovery: { attention: [] },
        retryHydration: vi.fn(),
        reapplyIntent: vi.fn(),
        isLoaded: progressState.isLoaded,
        storageScope: storageScopeState.value,
    }),
}));

vi.mock('@/hooks/useReadingTimer', () => ({
    useReadingTimer: vi.fn(() => ({
        formattedTime: '0:00',
    })),
}));

vi.mock('@/hooks/useHighlights', () => ({
    useHighlight: (id: string | null) => ({ data: resolvedTargetState.data === undefined ? highlightsState.value.find(item => item.id === id) ?? null : resolvedTargetState.data, isSuccess: !resolvedTargetState.error, isPending: false, isError: resolvedTargetState.error, refetch: vi.fn() }),
    useHighlights: (...args: unknown[]) => {
        useHighlightsSpy(...args);
        return {
            data: highlightsState.value,
            isLoading: false,
            error: null,
        };
    },
}));

vi.mock('@/hooks/useReaderSettings', () => ({
    useReaderSettings: () => ({
        readerTheme: 'light',
        fontFamily: 'sans',
        fontSize: 'medium',
        lineHeight: 'default',
        syncFromCloud: syncFromCloudMock,
    }),
}));

vi.mock('@/hooks/useMediaQuery', () => ({
    useMediaQuery: vi.fn(() => true),
}));

describe('ReaderView', () => {
    const mockContent: ContentItemWithSegments = {
        id: 'test-item-1',
        title: 'Test Title',
        author: 'Test Author',
        type: 'article',
        duration_seconds: 600,
        cover_image_url: 'https://example.com/cover.jpg',
        created_at: '',
        updated_at: '',
        version: 1,
        source_id: 'src1',
        audio_url: null,
        embedding: null,
        estimated_reading_time_minutes: 10,
        quick_mode_json: { big_idea: 'The giant idea' } as any,
        publish_date: null,
        source_url: null,
        category: null,
        status: 'published',
        is_processed: true,
        processing_error: null,
        raw_content: null,
        segments: [
            {
                id: 'seg-1',
                item_id: 'item-1',
                order_index: 0,
                title: 'Segment 1',
                markdown_body: 'Body 1',
                start_time_sec: null,
                end_time_sec: null,
            },
        ],
    } as any;

    beforeEach(() => {
        vi.clearAllMocks();
        completionSuspension.promise = null;
        notesDrawerSpy.mockClear();
        removeFromProgressMock.mockClear();
        progressState.value = null;
        progressState.isLoaded = true;
        realAudioState.value = false;
        readerHeroHeaderSpy.mockClear();
        routerReplaceMock.mockClear();
        searchParamsState.value = '';
        realAccordionState.value = false;
        resolvedTargetState.data = undefined; resolvedTargetState.error = false;
        segmentAccordionSpy.mockClear();
        storageScopeState.value = 'guest';
        highlightsState.value = [];
        useHighlightsSpy.mockClear();
        vi.mocked(useMediaQuery).mockReturnValue(true);
        saveReadingProgressMock.mockReset();
        toastSuccessMock.mockClear();
        window.scrollTo = vi.fn();
        localStorageState.clear();
        vi.mocked(window.localStorage.getItem).mockImplementation((key: string) => localStorageState.get(key) ?? null);
        vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
            localStorageState.set(key, value);
        });
        vi.mocked(window.localStorage.removeItem).mockImplementation((key: string) => {
            localStorageState.delete(key);
        });
        vi.mocked(window.localStorage.clear).mockImplementation(() => {
            localStorageState.clear();
        });
        localStorage.clear();
        document.body.innerHTML = '';
        syncFromCloudMock.mockClear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    });

    describe('resume initialization with the real audio player', () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [0, 1, 2].map(index => ({
                ...mockContent.segments[0],
                id: `seg-${index + 1}`,
                order_index: index,
                start_time_sec: index * 30,
                end_time_sec: (index + 1) * 30,
            })),
        };

        function renderAudio(content: ContentItemWithSegments = timedContent, loadMetadata = true) {
            realAudioState.value = true;
            const view = render(<ReaderView content={content} />);
            const audio = view.container.querySelector('audio')!;
            let nativeTime = 0;
            const seeks: number[] = [];
            Object.defineProperty(audio, 'duration', { configurable: true, value: 90 });
            Object.defineProperty(audio, 'currentTime', {
                configurable: true,
                get: () => nativeTime,
                set: (time: number) => { seeks.push(time); nativeTime = time; },
            });
            if (loadMetadata) fireEvent(audio, new Event('loadedmetadata'));
            return {
                ...view, audio, seeks,
                advance(time: number) {
                    nativeTime = time;
                    fireEvent(audio, new Event('timeupdate'));
                },
            };
        }

        afterEach(() => { vi.useRealTimers(); });

        it.each([true, false])('persists Finish exactly once across late account hydration and reload (prior row=%s)', async prior => {
            vi.useFakeTimers();
            const real = await vi.importActual<typeof progressModule>('@/hooks/useReadingProgress');
            vi.spyOn(progressModule, 'useReadingProgress').mockImplementation(real.useReadingProgress);
            const scope = 'user:11111111-1111-4111-8111-111111111111';
            const key = progressKey(scope, timedContent.id);
            Object.defineProperty(localStorage, 'length', { configurable: true, get: () => localStorageState.size });
            localStorage.key = (i: number) => Array.from(localStorageState.keys())[i] ?? null;
            const hydration = Promise.withResolvers<unknown>();
            const acknowledgement = Promise.withResolvers<unknown>();
            fetchLibrary.mockReturnValueOnce(hydration.promise);
            commitProgress.mockReturnValueOnce(acknowledgement.promise);
            realAccordionState.value = true;
            realAudioState.value = true;
            const mount = () => render(<QueryClientProvider client={new QueryClient()}>
                <real.ReadingProgressProvider><ReaderView content={timedContent} /></real.ReadingProgressProvider>
            </QueryClientProvider>);
            const view = mount();
            const row = (completed: string[], revision: number) => ({
                content_id: timedContent.id, is_bookmarked: true, library_revision: revision,
                progress: { itemId: timedContent.id, completed, lastSegmentIndex: completed.length - 1,
                    maxSegmentIndex: completed.length - 1, isCompleted: completed.length === 3,
                    totalSegments: 3, lastReadAt: new Date().toISOString() },
            });
            fireEvent.click(view.container.querySelector('[data-reader-segment-id="seg-3"] button[aria-expanded]')!);
            fireEvent.click(screen.getByRole('button', { name: 'Finish Reading' }));
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(3);
            expect(commitProgress).not.toHaveBeenCalled();
            expect(localStorage.getItem(key)).toBeNull();
            expect(screen.queryByText('Saved')).toBeNull();
            await act(async () => hydration.resolve({
                manifest: { resetEpoch: 1, boundaryLibraryRevision: 1 }, records: prior ? [row(['seg-1'], 1)] : [],
            }));
            await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(3);
            expect(commitProgress).toHaveBeenCalledOnce();
            expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ isCompleted: true });
            expect(screen.getByText('Pending sync')).toBeInTheDocument();
            await act(async () => acknowledgement.resolve({ resetEpoch: 1, libraryRevision: 2, outcome: 'applied' }));
            expect(screen.getByText('Saved')).toBeInTheDocument();
            const stored = JSON.parse(localStorage.getItem(key)!);
            view.unmount();
            fetchLibrary.mockResolvedValueOnce({ manifest: { resetEpoch: 1, boundaryLibraryRevision: 2 },
                records: [row(stored.completed, 2)] });
            const reload = mount();
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(3);
            expect(commitProgress).toHaveBeenCalledOnce();
            reload.unmount();
        });

        it('merges only touched sections when a late read arrives during editing', async () => {
            vi.useFakeTimers();
            progressState.isLoaded = false;
            const view = renderAudio();
            fireEvent.click(screen.getByTestId('manual-complete-seg-2'));
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 2 };
            progressState.isLoaded = true;
            view.rerender(<ReaderView content={timedContent} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
            expect(saveReadingProgressMock).toHaveBeenCalledExactlyOnceWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-1', 'seg-2'], maxSegmentIndex: 2, isCompleted: false }));
        });

        it.each([true, false])('Undo restores the server baseline when Finish preceded loading (undo early=%s)', async early => {
            vi.useFakeTimers();
            progressState.isLoaded = false;
            const view = renderAudio();
            fireEvent.click(screen.getByTestId('finish-reading'));
            const undo = toastSuccessMock.mock.calls[0][1].action.onClick;
            if (early) act(undo);
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0 };
            progressState.isLoaded = true;
            view.rerender(<ReaderView content={timedContent} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            if (!early) act(undo);
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(1);
            expect(removeFromProgressMock).not.toHaveBeenCalled();
            if (early) expect(saveReadingProgressMock).not.toHaveBeenCalled();
            else expect(saveReadingProgressMock).toHaveBeenLastCalledWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-1'], isCompleted: false }));
        });

        it('discards stale Undo after changing accounts', () => {
            const view = renderAudio();
            fireEvent.click(screen.getByTestId('finish-reading'));
            const undo = toastSuccessMock.mock.calls[0][1].action.onClick;
            storageScopeState.value = 'user:another';
            view.rerender(<ReaderView content={timedContent} />);
            act(undo);
            expect(removeFromProgressMock).not.toHaveBeenCalled();
            expect(saveReadingProgressMock).toHaveBeenCalledOnce();
        });

        it('does not remove a title when Undo follows a refused device write', () => {
            saveReadingProgressMock.mockReturnValueOnce(false);
            renderAudio();
            fireEvent.click(screen.getByTestId('finish-reading'));
            act(() => toastSuccessMock.mock.calls[0][1].action.onClick());
            expect(removeFromProgressMock).not.toHaveBeenCalled();
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(0);
        });

        it('flushes once across pagehide, timer and unmount', async () => {
            vi.useFakeTimers();
            const view = renderAudio();
            fireEvent.click(screen.getByTestId('manual-complete-seg-1'));
            act(() => { window.dispatchEvent(new Event('pagehide')); });
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            view.unmount();
            expect(saveReadingProgressMock).toHaveBeenCalledOnce();
        });

        it('does not replay a buffered edit or Finish undo after a library reset', async () => {
            vi.useFakeTimers();
            renderAudio();
            fireEvent.click(screen.getByTestId('finish-reading'));
            fireEvent.click(screen.getByTestId('manual-incomplete-seg-1'));
            act(() => { window.dispatchEvent(new CustomEvent('netflux_library_reset', { detail: { scope: 'guest' } })); });
            act(() => toastSuccessMock.mock.calls[0][1].action.onClick());
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(saveReadingProgressMock).toHaveBeenCalledOnce();
            expect(removeFromProgressMock).not.toHaveBeenCalled();
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(0);
        });

        it.each([true, false])('does not credit a seek to the end (playing=%s), even with native ended', async playing => {
            vi.useFakeTimers();
            const view = renderAudio();
            if (playing) fireEvent.play(view.audio);
            fireEvent.change(screen.getByLabelText('Seek timeline'), { target: { value: '90' } });
            view.advance(90);
            fireEvent.pause(view.audio);
            fireEvent.ended(view.audio);
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].segmentsCompleted).toBe(0);
            expect(saveReadingProgressMock).not.toHaveBeenCalled();
        });

        it('credits only the section heard after an external seek, including the rounded final boundary', async () => {
            vi.useFakeTimers();
            const view = renderAudio();
            fireEvent.play(view.audio);
            view.advance(4);
            fireEvent.seeking(view.audio);
            view.advance(60);
            fireEvent.seeked(view.audio);
            view.advance(89.4);
            fireEvent.pause(view.audio);
            fireEvent.ended(view.audio);
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(saveReadingProgressMock).toHaveBeenCalledExactlyOnceWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-3'], isCompleted: false }));
        });

        it('handles rounded narration ends without crediting sections omitted from synthesis', async () => {
            vi.useFakeTimers();
            const partialNarration = { ...timedContent, segments: timedContent.segments.map((segment, index) =>
                index === 1 ? { ...segment, start_time_sec: null, end_time_sec: null } : segment) };
            const view = renderAudio(partialNarration);
            Object.defineProperty(view.audio, 'duration', { configurable: true, value: 89.7 });
            fireEvent.play(view.audio);
            view.advance(89.7);
            fireEvent.pause(view.audio);
            fireEvent.ended(view.audio);
            await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
            expect(saveReadingProgressMock).toHaveBeenCalledExactlyOnceWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-1', 'seg-3'], isCompleted: false }));
        });

        it('does not credit the skipped portion when only the last fraction plays', async () => {
            vi.useFakeTimers();
            const view = renderAudio();
            fireEvent.play(view.audio);
            fireEvent.change(screen.getByLabelText('Seek timeline'), { target: { value: '89' } });
            view.advance(90);
            fireEvent.ended(view.audio);
            await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
            expect(saveReadingProgressMock).not.toHaveBeenCalled();
        });

        it('honours Finish while play() is waiting for audio to buffer', async () => {
            const view = renderAudio();
            const starting = Promise.withResolvers<void>();
            vi.spyOn(view.audio, 'play').mockReturnValue(starting.promise);
            fireEvent.click(screen.getByRole('button', { name: 'Play' }));
            fireEvent.click(screen.getByTestId('finish-reading'));
            await act(async () => starting.resolve());
            expect(segmentAccordionSpy.mock.lastCall?.[0].expandedSegmentId).toBeNull();
            expect(segmentAccordionSpy.mock.lastCall?.[0].scrollRequest).toBeNull();
        });

        it('preserves listening across pause and resume without granting the skipped section', async () => {
            vi.useFakeTimers();
            const view = renderAudio();
            fireEvent.play(view.audio);
            view.advance(12);
            fireEvent.pause(view.audio);
            fireEvent.play(view.audio);
            view.advance(31);
            fireEvent.change(screen.getByLabelText('Seek timeline'), { target: { value: '60' } });
            view.advance(90);
            fireEvent.ended(view.audio);
            await act(async () => { await vi.advanceTimersByTimeAsync(1200); });
            expect(saveReadingProgressMock).toHaveBeenCalledExactlyOnceWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-1', 'seg-3'], isCompleted: false }));
        });

        it('restores a paused playhead without marking skipped sections complete', async () => {
            vi.useFakeTimers();
            localStorageState.set(audioResumeKey('guest', timedContent.id), JSON.stringify({
                currentTimeSec: 65, audioSource: timedContent.audio_url, lastUpdatedAt: new Date().toISOString(),
            }));
            const view = renderAudio();
            view.advance(65);
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(view.audio.currentTime).toBe(65);
            expect(saveReadingProgressMock).not.toHaveBeenCalled();
        });

        it.each(['collapse', 'finish'])('holds a manual %s through playback until explicit Follow', action => {
            const view = renderAudio();
            fireEvent.play(view.audio);
            view.advance(4);
            if (action === 'collapse') act(() => segmentAccordionSpy.mock.lastCall?.[0].onExpandedSegmentChange(null));
            else fireEvent.click(screen.getByTestId('finish-reading'));
            view.advance(34);
            expect(segmentAccordionSpy.mock.lastCall?.[0].expandedSegmentId).toBeNull();
            expect(segmentAccordionSpy.mock.lastCall?.[0].scrollRequest).toBeNull();
            act(() => readerHeroHeaderSpy.mock.lastCall?.[0].onResumeAudioFollow());
            expect(segmentAccordionSpy.mock.lastCall?.[0].expandedSegmentId).toBe('seg-2');
        });

        it('cannot derive account progress from paused guest audio without consent', async () => {
            vi.useFakeTimers();
            storageScopeState.value = 'user:listener';
            localStorage.setItem(audioResumeKey('guest', timedContent.id), JSON.stringify({
                currentTimeSec: 49, audioSource: timedContent.audio_url, lastUpdatedAt: new Date().toISOString(),
            }));
            const view = renderAudio();
            await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
            expect(view.audio.paused).toBe(true);
            expect(view.audio.currentTime).toBe(0);
            expect(saveReadingProgressMock).not.toHaveBeenCalled();
            expect(localStorageState.has(audioResumeKey('user:listener', timedContent.id))).toBe(false);
        });

        it.each(['guest', 'user:listener'])('does not rewind segment 2 when the first progress save publishes (%s)', async scope => {
            vi.useFakeTimers();
            storageScopeState.value = scope;
            saveReadingProgressMock.mockImplementation((_id, progress) => { progressState.value = progress; });
            const view = renderAudio();
            fireEvent(view.audio, new Event('play'));
            view.advance(31.3);
            await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
            expect(saveReadingProgressMock).toHaveBeenCalledWith(timedContent.id,
                expect.objectContaining({ completed: ['seg-1'] }));
            expect(view.audio.currentTime).toBe(31.3);
            expect(view.seeks).toEqual([]);
            view.advance(61.3);
            await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
            expect(progressState.value?.completed).toEqual(['seg-1', 'seg-2']);
            expect(view.seeks).toEqual([]);
        });

        it.each(['playing', 'paused'])('keeps the chosen position when cloud progress arrives after playback starts (%s)', state => {
            progressState.isLoaded = false;
            const view = renderAudio();
            fireEvent(view.audio, new Event('play'));
            view.advance(10);
            if (state === 'paused') fireEvent(view.audio, new Event('pause'));
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0 };
            progressState.isLoaded = true;
            view.rerender(<ReaderView content={timedContent} />);
            expect(view.audio.currentTime).toBe(10);
            expect(view.seeks).toEqual([]);
            expect(readerHeroHeaderSpy.mock.lastCall?.[0].initialAudioTimeSec).toBe(0);
        });

        it('does not replace a manual timeline seek with late cloud progress', () => {
            progressState.isLoaded = false;
            const view = renderAudio();
            fireEvent.change(screen.getByLabelText('Seek timeline'), { target: { value: '12' } });
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0 };
            progressState.isLoaded = true;
            view.rerender(<ReaderView content={timedContent} />);
            expect(view.audio.currentTime).toBe(12);
            expect(view.seeks).toEqual([12]);
        });

        it('still resumes at the earliest unfinished section when progress arrives before playback', () => {
            progressState.isLoaded = false;
            const view = renderAudio();
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0 };
            progressState.isLoaded = true;
            view.rerender(<ReaderView content={timedContent} />);
            expect(view.audio.currentTime).toBe(30);
            expect(view.seeks).toEqual([30]);
        });

        it('keeps a saved resume queued when Play precedes audio metadata', () => {
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0 };
            const view = renderAudio(timedContent, false);
            fireEvent(view.audio, new Event('play'));
            fireEvent(view.audio, new Event('loadedmetadata'));
            expect(view.audio.currentTime).toBe(30);
            expect(view.seeks).toEqual([30]);
        });

        it('still restores a local audio position when there is no reading progress', () => {
            localStorageState.set(audioResumeKey('guest', timedContent.id), JSON.stringify({
                currentTimeSec: 42,
                audioSource: timedContent.audio_url,
                lastUpdatedAt: new Date().toISOString(),
            }));
            const view = renderAudio();
            expect(view.audio.currentTime).toBe(42);
            expect(view.seeks).toEqual([42]);
        });
    });

    describe.each([true, false])('quotation integrity with real Markdown (desktop=%s)', (desktop) => {
        it.each([
            { name: 'unchanged', body: 'concentration improves.', start: 0, end: 13, expected: 0 },
            { name: 'shifted unique', body: 'Intro concentration improves.', start: 0, end: 13, expected: 6 },
            { name: 'replaced', body: 'collaboration improves.', start: 0, end: 13, expected: null },
            { name: 'missing out of bounds', body: 'short', start: 672, end: 685, expected: null },
            { name: 'valid second duplicate', body: 'concentration and concentration.', start: 18, end: 31, expected: 18 },
            { name: 'ambiguous stale duplicate', body: 'concentration and concentration.', start: 9, end: 22, expected: null },
            { name: 'ambiguous legacy duplicate', body: 'concentration and concentration.', start: null, end: null, expected: null },
            { name: 'unique legacy', body: 'Intro concentration improves.', start: null, end: null, expected: 6 },
            { name: 'valid second duplicate after heading', body: '## Heading\n\nconcentration and concentration.', start: 26, end: 39, expected: 18 },
            { name: 'stale duplicate after heading', body: '## Heading\n\nconcentration and concentration.', start: 25, end: 38, expected: null },
            { name: 'Markdown inline nodes', body: 'Intro **concen**tration improves.', start: 0, end: 13, expected: 6 },
        ])('rendering and linked opening agree: $name', async ({ body, start, end, expected }) => {
            realAccordionState.value = true;
            vi.mocked(useMediaQuery).mockReturnValue(desktop);
            const target = Object.freeze({
                id: 'integrity-target', user_id: 'synthetic-owner', content_item_id: mockContent.id,
                segment_id: 'seg-1', highlighted_text: 'concentration', note_body: 'Keep this attached thought.',
                color: 'yellow', anchor_start: start, anchor_end: end,
                created_at: '2026-10-23T00:00:00Z', updated_at: null, content_item: null, segment: null,
            });
            highlightsState.value = [target];
            const before = JSON.stringify(target);
            const content = { ...mockContent, segments: [
                { ...mockContent.segments[0], markdown_body: body },
                { ...mockContent.segments[0], id: 'other-section', order_index: 1, title: 'Other section', markdown_body: 'concentration in another chapter.' },
            ] };
            const { container, unmount } = render(<ReaderView content={content} />);
            fireEvent.click(screen.getByRole('button', { name: /Segment 1/ }));
            const renderedMarks = Array.from(container.querySelectorAll('mark[data-id="integrity-target"]'));
            expect(renderedMarks.map(mark => mark.textContent).join('')).toBe(expected === null ? '' : target.highlighted_text);
            unmount();

            searchParamsState.value = 'highlightId=integrity-target';
            const linked = render(<ReaderView content={content} />);
            if (expected === null) {
                expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('Saved passage could not be located.');
                expect(linked.container.querySelector('mark[data-id="integrity-target"]')).toBeNull();
                expect(linked.container.querySelector('[data-highlight-spotlight]')).toBeNull();
            } else {
                await waitFor(() => expect(linked.container.querySelector('mark[data-id="integrity-target"]')).toHaveAttribute('data-highlight-spotlight', 'true'));
                const marks = Array.from(linked.container.querySelectorAll('mark[data-id="integrity-target"]'));
                expect(marks.map(mark => mark.textContent).join('')).toBe(target.highlighted_text);
                const paragraph = marks[0].closest('p')!;
                const prefix = document.createRange();
                prefix.setStart(paragraph, 0);
                prefix.setEndBefore(marks[0]);
                expect(prefix.toString().length).toBe(expected);
                expect(marks.every(mark => mark.closest('[data-reader-segment-id]')?.getAttribute('data-reader-segment-id') === 'seg-1')).toBe(true);
            }
            // Mount the other chapter too: no recovery is allowed to escape the saved section.
            fireEvent.click(screen.getByRole('button', { name: /Other section/ }));
            expect(linked.container.querySelector('[data-reader-segment-id="other-section"] mark')).toBeNull();
            expect(notesDrawerSpy.mock.lastCall?.[0].highlights).toContainEqual(target);
            expect(JSON.stringify(target)).toBe(before);
            expect(routerReplaceMock).not.toHaveBeenCalled();
        });
    });

    it('renders the layout components including header, accordion, and drawers', async () => {
        render(<ReaderView content={mockContent} />);

        expect(screen.getByTestId('mock-hero-header')).toBeInTheDocument();
        expect(screen.getByTestId('mock-segment-accordion')).toBeInTheDocument();
        expect(await screen.findByTestId('mock-notes-drawer')).toBeInTheDocument();
        expect(screen.getByTestId('mock-text-toolbar')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Discuss ideas' })).toBeInTheDocument();

        // Before completion, displays feedback form
        expect(screen.getByTestId('mock-content-feedback')).toBeInTheDocument();
    });

    it('requests the full per-item highlight cap for the reader', () => {
        render(<ReaderView content={mockContent} />);

        expect(useHighlightsSpy).toHaveBeenCalledWith('test-item-1', { limit: 50 });
    });

    it('lets readers open Ask Author before full completion', async () => {
        render(<ReaderView content={mockContent} />);

        fireEvent.click(screen.getByRole('button', { name: 'Discuss ideas' }));

        await waitFor(() => {
            expect(screen.getByTestId('mock-author-chat')).toBeInTheDocument();
            expect(screen.getByText('Test Author')).toBeInTheDocument();
            expect(screen.getByText('in-progress-chat')).toBeInTheDocument();
        });
    });

    it('closes the pre-completion author chat once the reader reaches completion', async () => {
        render(<ReaderView content={mockContent} />);

        fireEvent.click(screen.getByRole('button', { name: 'Discuss ideas' }));

        await waitFor(() => {
            expect(screen.getByTestId('mock-author-chat')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId('manual-complete-seg-1'));

        await waitFor(() => {
            expect(screen.queryByTestId('mock-author-chat')).not.toBeInTheDocument();
            expect(screen.getByTestId('mock-completion-card')).toBeInTheDocument();
        });
    });

    it('passes the audio sync callback into the hero header when narration exists', () => {
        render(<ReaderView content={{ ...mockContent, audio_url: 'https://example.com/audio.mp3' }} />);

        expect(readerHeroHeaderSpy).toHaveBeenCalledWith(expect.objectContaining({
            onAudioTimeChange: expect.any(Function),
        }));
    });

    it('does not mark a segment as completed when the user opens it manually', async () => {
        render(<ReaderView content={mockContent} />);

        fireEvent.click(screen.getByTestId('manual-open-seg-1'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.completedSegments.has('seg-1')).toBe(false);
        });
    });

    it('marks a segment as completed when the user explicitly completes it', async () => {
        render(<ReaderView content={mockContent} />);

        fireEvent.click(screen.getByTestId('manual-complete-seg-1'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.completedSegments.has('seg-1')).toBe(true);
        });
    });

    it('opens the first incomplete section after a progress choice', async () => {
        const content = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                { ...mockContent.segments[0], start_time_sec: 0 },
                { ...mockContent.segments[0], id: 'seg-2', order_index: 1, start_time_sec: 30 },
            ],
        } as ContentItemWithSegments;
        render(<ReaderView content={content} />);

        fireEvent.click(screen.getByTestId('choose-partial-progress'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBe('seg-2');
            expect(latestProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestProps?.scrollRequest).toEqual(expect.objectContaining({
                segmentId: 'seg-2',
                focusAfterScroll: true,
            }));
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 30,
            }));
        });
        expect(screen.queryByTestId('choose-partial-progress')).not.toBeInTheDocument();
    });

    it.each([
        { label: 'desktop', width: 1280, height: 800, reducedMotion: false, behavior: 'smooth' },
        { label: 'mobile with reduced motion', width: 390, height: 844, reducedMotion: true, behavior: 'auto' },
    ])('closes open sections and reaches completion on $label', async ({ width, height, reducedMotion, behavior }) => {
        const content = {
            ...mockContent,
            segments: [
                mockContent.segments[0],
                { ...mockContent.segments[0], id: 'seg-2', order_index: 1 },
            ],
        } as ContentItemWithSegments;
        const scrollIntoView = vi.fn();
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 1000 } as DOMRect);
        vi.stubGlobal('innerWidth', width);
        vi.stubGlobal('innerHeight', height);
        vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reducedMotion }));
        render(<ReaderView content={content} />);

        fireEvent.click(screen.getByTestId('manual-open-seg-1'));
        expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBe('seg-1');
        fireEvent.click(screen.getByTestId('choose-complete-progress'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBeNull();
            expect(latestProps?.completedSegments.size).toBe(2);
            expect(screen.getByTestId('mock-completion-card')).toBeInTheDocument();
            expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior });
            expect(screen.getByRole('region', { name: 'Reading complete' })).toHaveFocus();
        });
        expect(screen.queryByTestId('choose-complete-progress')).not.toBeInTheDocument();
    });

    it.each([
        { label: 'without narration', audioUrl: null },
        { label: 'with narration', audioUrl: 'https://example.com/audio.mp3' },
    ])('keeps all sections collapsed for a new reader $label without scrolling or starting audio', async ({ audioUrl }) => {
        render(<ReaderView content={{ ...mockContent, audio_url: audioUrl }} />);

        await waitFor(() => {
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestAccordionProps?.expandedSegmentId).toBeNull();
            expect(latestAccordionProps?.scrollRequest).toBeNull();
            expect(latestAccordionProps?.activeNarratedSegmentId).toBeNull();
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 0,
            }));
        });

        expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('automatically resumes at the earliest unfinished segment and cues its audio without autoplaying', async () => {
        progressState.value = {
            completed: ['seg-1', 'seg-3'],
            maxSegmentIndex: 2,
            lastSegmentIndex: 2,
            isCompleted: true,
        };

        const resumableContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        localStorage.setItem(audioResumeKey('guest', 'test-item-1'), JSON.stringify({
            currentTimeSec: 65,
            lastUpdatedAt: '2026-08-11T00:00:00.000Z',
            audioSource: 'https://example.com/audio.mp3',
        }));

        const { rerender } = render(<ReaderView content={resumableContent} />);

        await waitFor(() => {
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestAccordionProps?.expandedSegmentId).toBe('seg-2');
            expect(latestAccordionProps?.scrollRequest).toEqual(expect.objectContaining({
                segmentId: 'seg-2',
                focusAfterScroll: true,
            }));
            expect(latestAccordionProps?.activeNarratedSegmentId).toBeNull();
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 30,
            }));
        });

        expect(routerReplaceMock).not.toHaveBeenCalled();

        searchParamsState.value = '';
        resolvedTargetState.data = undefined; resolvedTargetState.error = false;
        storageScopeState.value = 'user:user-a';
        rerender(<ReaderView content={resumableContent} />);

        await waitFor(() => {
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBe('seg-2');
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 30,
            }));
        });
    });

    it('starts completed content at the top for rereading', async () => {
        progressState.value = {
            completed: ['seg-1', 'seg-2'],
            maxSegmentIndex: 1,
            lastSegmentIndex: 1,
            isCompleted: true,
        };

        const multiSegmentContent = {
            ...mockContent,
            segments: [
                ...mockContent.segments,
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: null,
                    end_time_sec: null,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={multiSegmentContent} />);

        await waitFor(() => {
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.completedSegments.has('seg-1')).toBe(true);
        });

        expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBeNull();
        expect(routerReplaceMock).not.toHaveBeenCalled();
    });

    it('reopens a finished read when one section is marked incomplete', async () => {
        vi.useFakeTimers();
        try {
            progressState.value = {
                completed: ['seg-1'],
                maxSegmentIndex: -1,
                lastSegmentIndex: -1,
                isCompleted: true,
            };
            render(<ReaderView content={mockContent} />);
            expect(screen.getByTestId('mock-completion-card')).toBeInTheDocument();

            fireEvent.click(screen.getByTestId('manual-incomplete-seg-1'));
            expect(screen.queryByTestId('mock-completion-card')).not.toBeInTheDocument();
            expect(readerHeroHeaderSpy.mock.lastCall?.[0]?.segmentsCompleted).toBe(0);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(1100);
            });
            expect(saveReadingProgressMock).toHaveBeenLastCalledWith('test-item-1', expect.objectContaining({
                completed: [],
                manuallyIncomplete: ['seg-1'],
                isCompleted: false,
                maxSegmentIndex: 0,
            }));
        } finally {
            vi.useRealTimers();
        }
    });

    it('keeps an explicitly incomplete section unchecked when audio resumes past it', async () => {
        vi.useFakeTimers();
        try {
            const timedContent = {
                ...mockContent,
                audio_url: 'https://example.com/audio.mp3',
                segments: [
                    { ...mockContent.segments[0], start_time_sec: 0, end_time_sec: 30 },
                    { ...mockContent.segments[0], id: 'seg-2', order_index: 1, start_time_sec: 30, end_time_sec: 60 },
                ],
            } as ContentItemWithSegments;
            progressState.value = {
                completed: ['seg-1'],
                maxSegmentIndex: 1,
                lastSegmentIndex: 1,
                isCompleted: false,
            };
            const { unmount } = render(<ReaderView content={timedContent} />);
            fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
            fireEvent.click(screen.getByTestId('manual-incomplete-seg-1'));
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.completedSegments.has('seg-1')).toBe(false);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(1100);
            });
            const saved = saveReadingProgressMock.mock.lastCall?.[1];
            expect(saved).toEqual(expect.objectContaining({ completed: [], manuallyIncomplete: ['seg-1'] }));

            unmount();
            progressState.value = saved;
            render(<ReaderView content={timedContent} />);
            fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.completedSegments.has('seg-1')).toBe(false);

            fireEvent.click(screen.getByTestId('manual-complete-seg-1'));
            await act(async () => {
                await vi.advanceTimersByTimeAsync(1100);
            });
            expect(saveReadingProgressMock.mock.lastCall?.[1]).toEqual(expect.objectContaining({ completed: ['seg-1'] }));
            expect(saveReadingProgressMock.mock.lastCall?.[1]?.manuallyIncomplete).toBeUndefined();
        } finally {
            vi.useRealTimers();
        }
    });

    it('requests one celebration for manual completion, not rerenders or restored progress', () => {
        const { rerender, unmount } = render(<ReaderView content={mockContent} />);
        fireEvent.click(screen.getByTestId('finish-reading'));
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'true');
        fireEvent.click(screen.getByTestId('consume-celebration'));
        rerender(<ReaderView content={mockContent} />);
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
        unmount();
        progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0, lastSegmentIndex: 0, isCompleted: true };
        render(<ReaderView content={mockContent} />);
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
    });

    it('keeps an offscreen celebration pending through a progress save', async () => {
        vi.useFakeTimers();
        try {
            render(<ReaderView content={mockContent} />);
            fireEvent.click(screen.getByTestId('finish-reading'));
            await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
            expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'true');
            fireEvent.click(screen.getByTestId('consume-celebration'));
            expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
        } finally { vi.useRealTimers(); }
    });

    it('requests a celebration when audio newly completes the content, without repeating it on another ended signal', () => {
        render(<ReaderView content={{ ...mockContent, audio_url: 'https://example.com/audio.mp3' }} />);
        fireEvent.click(screen.getByTestId('sync-audio-ended'));
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'true');
        fireEvent.click(screen.getByTestId('consume-celebration'));
        fireEvent.click(screen.getByTestId('sync-audio-ended-short'));
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
    });

    it('clears an unshown celebration on account change and Undo', () => {
        const { rerender } = render(<ReaderView content={mockContent} />);
        fireEvent.click(screen.getByTestId('finish-reading'));
        act(() => toastSuccessMock.mock.calls[0][1].action.onClick());
        expect(screen.queryByTestId('mock-completion-card')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('finish-reading'));
        storageScopeState.value = 'user:another-account';
        progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0, lastSegmentIndex: 0, isCompleted: true };
        rerender(<ReaderView content={mockContent} />);
        expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
    });

    it.each([
        { label: 'desktop offscreen', desktop: true, reducedMotion: false, top: 1000, scrolls: true },
        { label: 'narrow offscreen', desktop: false, reducedMotion: false, top: 20, scrolls: true },
        { label: 'reduced motion', desktop: false, reducedMotion: true, top: 1000, scrolls: true },
        { label: 'already visible', desktop: true, reducedMotion: false, top: 200, scrolls: false },
    ])('Finish Reading reaches completion once when $label', async ({ desktop, reducedMotion, top, scrolls }) => {
        vi.useFakeTimers();
        try {
            vi.mocked(useMediaQuery).mockReturnValue(desktop);
            vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reducedMotion }));
            const scrollIntoView = vi.fn();
            Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
            vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
            const { rerender } = render(<ReaderView content={mockContent} />);
            fireEvent.click(screen.getByTestId('manual-open-seg-1'));
            fireEvent.click(screen.getByTestId('finish-reading'));
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');
            expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'true');
            await act(async () => { await vi.advanceTimersByTimeAsync(300); });
            expect(scrollIntoView).not.toHaveBeenCalled();
            await act(async () => { await vi.advanceTimersByTimeAsync(100); });
            const completion = screen.getByRole('region', { name: 'Reading complete' });
            expect(completion).toHaveFocus();
            expect(scrollIntoView).toHaveBeenCalledTimes(scrolls ? 1 : 0);
            if (scrolls) expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
            expect(saveReadingProgressMock).toHaveBeenCalledWith(mockContent.id, expect.objectContaining({ isCompleted: true }));
            rerender(<ReaderView content={mockContent} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
            expect(scrollIntoView).toHaveBeenCalledTimes(scrolls ? 1 : 0);
            expect(window.scrollTo).not.toHaveBeenCalled();
        } finally { vi.useRealTimers(); }
    });

    it('Undo cancels pending Finish Reading navigation', async () => {
        vi.useFakeTimers();
        try {
            const scrollIntoView = vi.fn();
            Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
            render(<ReaderView content={mockContent} />);
            fireEvent.click(screen.getByTestId('finish-reading'));
            act(() => { toastSuccessMock.mock.calls[0][1].action.onClick(); });
            await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
            expect(screen.queryByRole('region', { name: 'Reading complete' })).not.toBeInTheDocument();
            expect(scrollIntoView).not.toHaveBeenCalled();
            expect(removeFromProgressMock).toHaveBeenCalledWith(mockContent.id);
            fireEvent.click(screen.getByTestId('finish-reading'));
            act(() => toastSuccessMock.mock.calls.at(-1)![1].action.onClick());
            expect(screen.queryByTestId('mock-completion-card')).not.toBeInTheDocument();
        } finally { vi.useRealTimers(); }
    });

    it.each(['account', 'content'])('does not carry a pending Finish Reading destination into another %s', async (change) => {
        vi.useFakeTimers();
        try {
            const scrollIntoView = vi.fn();
            Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
            vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 1000 } as DOMRect);
            const { rerender } = render(<ReaderView content={mockContent} />);
            fireEvent.click(screen.getByTestId('finish-reading'));
            if (change === 'account') storageScopeState.value = 'user:next-account';
            progressState.value = { completed: ['seg-1'], maxSegmentIndex: 0, lastSegmentIndex: 0, isCompleted: true };
            rerender(<ReaderView content={change === 'content' ? { ...mockContent, id: 'next-content' } : mockContent} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
            expect(screen.getByTestId('mock-completion-card')).toHaveAttribute('data-celebrate', 'false');
            expect(screen.getByRole('region', { name: 'Reading complete' })).not.toHaveFocus();
            expect(scrollIntoView).not.toHaveBeenCalled();
        } finally { vi.useRealTimers(); }
    });

    it('retains pending completion navigation while the completion card suspends on its first load', async () => {
        vi.useFakeTimers();
        try {
            const scrollIntoView = vi.fn();
            Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
            vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 1000 } as DOMRect);
            let release: () => void = () => {};
            completionSuspension.promise = new Promise<void>(resolve => { release = resolve; });
            render(<Suspense fallback={<p>Loading completion</p>}>
                <ReaderView content={{ ...mockContent, audio_url: 'https://example.com/synthetic.wav' }} />
            </Suspense>);
            fireEvent.click(screen.getByTestId('finish-reading'));
            expect(screen.getByText('Loading completion')).toBeVisible();
            await act(async () => {
                completionSuspension.promise = null;
                release();
            });
            await act(async () => { await vi.advanceTimersByTimeAsync(400); });
            expect(screen.getByRole('region', { name: 'Reading complete' })).toHaveFocus();
            expect(scrollIntoView).toHaveBeenCalledTimes(1);
        } finally { completionSuspension.promise = null; vi.useRealTimers(); }
    });

    it('finishes all segments and lets undo restore the prior reading state', async () => {
        progressState.value = {
            completed: ['seg-1'],
            maxSegmentIndex: 0,
            lastSegmentIndex: 0,
        };

        const multiSegmentContent = {
            ...mockContent,
            segments: [
                ...mockContent.segments,
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: null,
                    end_time_sec: null,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: null,
                    end_time_sec: null,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={multiSegmentContent} />);

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestProps?.completedSegments.has('seg-2')).toBe(false);
            expect(latestProps?.completedSegments.has('seg-3')).toBe(false);
        });

        fireEvent.click(screen.getByTestId('finish-reading'));

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(3);
            expect(latestAccordionProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-2')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-3')).toBe(true);
            expect(screen.getByTestId('mock-completion-card')).toBeInTheDocument();
        });

        expect(saveReadingProgressMock).toHaveBeenLastCalledWith(
            'test-item-1',
            expect.objectContaining({
                completed: ['seg-1', 'seg-2', 'seg-3'],
                isCompleted: true,
                maxSegmentIndex: 2,
            })
        );

        const undoAction = toastSuccessMock.mock.calls[0]?.[1]?.action;
        expect(undoAction).toEqual(expect.objectContaining({ label: 'Undo' }));

        act(() => {
            undoAction.onClick();
        });

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(1);
            expect(latestAccordionProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-2')).toBe(false);
            expect(latestAccordionProps?.completedSegments.has('seg-3')).toBe(false);
            expect(screen.queryByTestId('mock-completion-card')).not.toBeInTheDocument();
        });

        expect(saveReadingProgressMock).toHaveBeenLastCalledWith(
            'test-item-1',
            expect.objectContaining({
                completed: ['seg-1'],
                isCompleted: false,
                maxSegmentIndex: 0,
            })
        );
        expect(removeFromProgressMock).not.toHaveBeenCalled();
    });

    it('filters stale saved completed segments against the current deep-mode segments', async () => {
        progressState.value = {
            completed: ['seg-1', 'seg-missing'],
            maxSegmentIndex: 4,
            lastSegmentIndex: 4,
        };

        render(<ReaderView content={mockContent} />);

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(1);
            expect(latestAccordionProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-missing')).toBe(false);
        });
    });

    it('renders the big idea if available', () => {
        const { container } = render(<ReaderView content={mockContent} />);
        expect(screen.getByText('The giant idea')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: 'The Big Idea' })).toBeInTheDocument();
        expect(container.querySelector('.reading-copy.reading-copy-default')).not.toBeNull();
    });

    it('does not resync reader settings on mount or remount', () => {
        const { rerender, unmount } = render(<ReaderView content={mockContent} />);

        expect(syncFromCloudMock).not.toHaveBeenCalled();

        rerender(<ReaderView content={mockContent} />);
        expect(syncFromCloudMock).not.toHaveBeenCalled();

        unmount();
        render(<ReaderView content={mockContent} />);
        expect(syncFromCloudMock).not.toHaveBeenCalled();
    });

    it('does not save reading progress when the reader is only opened passively', async () => {
        vi.useFakeTimers();

        try {
            render(<ReaderView content={mockContent} />);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000);
            });

            expect(saveReadingProgressMock).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('renders series navigation when the item belongs to a series', () => {
        render(
            <ReaderView
                content={{
                    ...mockContent,
                    series_id: 'series-1',
                    series_order: 2,
                    seriesContext: {
                        series: {
                            id: 'series-1',
                            slug: 'matthew',
                            title: 'Matthew',
                            description: null,
                        },
                        totalItems: 8,
                        currentOrder: 2,
                        previousItem: {
                            id: 'prev-1',
                            title: 'Matthew 1-4',
                            series_order: 1,
                        },
                        nextItem: {
                            id: 'next-1',
                            title: 'Matthew 8-12',
                            series_order: 3,
                        },
                    },
                }}
            />
        );

        expect(screen.getByText('Part 2 of 8 in Matthew')).toBeInTheDocument();
        expect(screen.queryByText('Guided reading sequence')).not.toBeInTheDocument();
        expect(screen.queryByText('You are reading item 2 in this sequence.')).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View all parts' })).toHaveAttribute('href', '/series/matthew');
        expect(screen.getByRole('link', { name: /Matthew 1-4/i })).toHaveAttribute('href', '/read/prev-1/matthew-1-4');
        expect(screen.getByRole('link', { name: /Matthew 8-12/i })).toHaveAttribute('href', '/read/next-1/matthew-8-12');
    });

    it('renders explicit first and last part states when adjacent items are missing', () => {
        render(
            <ReaderView
                content={{
                    ...mockContent,
                    series_id: 'series-1',
                    series_order: 1,
                    seriesContext: {
                        series: {
                            id: 'series-1',
                            slug: 'matthew',
                            title: 'Matthew',
                            description: null,
                        },
                        totalItems: 1,
                        currentOrder: 1,
                        previousItem: null,
                        nextItem: null,
                    },
                }}
            />
        );

        expect(screen.getByText('Start of the series')).toBeInTheDocument();
        expect(screen.getByText('End of the series')).toBeInTheDocument();
    });

    it('passes the current reader state into NotesDrawer', async () => {
        render(<ReaderView content={mockContent} />);

        await waitFor(() => {
            expect(notesDrawerSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    highlights: [],
                    isLoading: false,
                    hasError: false,
                    activeHighlightId: null,
                    isOpen: false,
                    onOpenChange: expect.any(Function),
                    onHighlightJump: expect.any(Function),
                    sections: [
                        {
                            id: 'seg-1',
                            title: 'Segment 1',
                        },
                    ],
                })
            );
        });

        expect(readerHeroHeaderSpy.mock.lastCall?.[0]?.isNotesDrawerOpen).toBe(false);

        act(() => {
            notesDrawerSpy.mock.lastCall?.[0]?.onOpenChange(true);
        });

        await waitFor(() => {
            expect(readerHeroHeaderSpy.mock.lastCall?.[0]?.isNotesDrawerOpen).toBe(true);
        });

        act(() => {
            readerHeroHeaderSpy.mock.lastCall?.[0]?.onMiniPlayerVisibilityChange(true);
            readerHeroHeaderSpy.mock.lastCall?.[0]?.onMiniPlayerBottomInsetChange(72);
        });

        await waitFor(() => {
            expect(notesDrawerSpy.mock.lastCall?.[0]?.isAudioMiniPlayerVisible).toBe(true);
        });

        const readerContent = screen.getByTestId('mock-hero-header').parentElement;
        expect(readerContent).toHaveClass('reader-audio-content-clearance');
        expect(readerContent).toHaveStyle('--reader-audio-viewport-bottom: 72px');
    });

    it('retains a highlightId URL param after jumping', async () => {
        searchParamsState.value = 'highlightId=highlight-1';
        progressState.value = {
            completed: ['seg-1'],
            maxSegmentIndex: 0,
            lastSegmentIndex: 0,
            isCompleted: false,
        };
        highlightsState.value = [
            {
                id: 'highlight-1',
                user_id: 'user-1',
                content_item_id: 'test-item-1',
                segment_id: 'seg-2',
                highlighted_text: 'Body 2',
                note_body: null,
                color: 'yellow',
                anchor_start: 0,
                anchor_end: 6,
                created_at: '2026-03-11T12:00:00.000Z',
                updated_at: null,
                content_item: null,
                segment: null,
            },
        ];

        const contentWithAnotherUnfinishedSegment = {
            ...mockContent,
            segments: [
                ...mockContent.segments,
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: null,
                    end_time_sec: null,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={contentWithAnotherUnfinishedSegment} />);

        await waitFor(() => {
            expect(notesDrawerSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    activeHighlightId: 'highlight-1',
                })
            );
        });

        expect(routerReplaceMock).not.toHaveBeenCalled();

        expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBe('seg-2');
    });

    it('resolves a target outside the first page and does not scroll again after a refetch/render', async () => {
        searchParamsState.value = 'highlightId=older-highlight';
        resolvedTargetState.data = { id: 'older-highlight', user_id: 'owner', content_item_id: mockContent.id, segment_id: 'seg-1', highlighted_text: 'Old saved passage', note_body: 'Old thought' };
        const view = render(<ReaderView content={mockContent} />);
        await waitFor(() => expect(window.scrollTo).toHaveBeenCalled());
        expect(notesDrawerSpy.mock.lastCall?.[0].highlights).toEqual(expect.arrayContaining([resolvedTargetState.data]));
        const scrollCount = vi.mocked(window.scrollTo).mock.calls.length;
        resolvedTargetState.data = { ...resolvedTargetState.data! };
        view.rerender(<ReaderView content={{ ...mockContent }} />);
        expect(vi.mocked(window.scrollTo).mock.calls.length).toBe(scrollCount);
        expect(routerReplaceMock).not.toHaveBeenCalled();
        view.unmount();
        render(<ReaderView content={mockContent} />);
        await waitFor(() => expect(vi.mocked(window.scrollTo).mock.calls.length).toBeGreaterThan(scrollCount));
    });

    it('distinguishes retryable target requests from unavailable targets', () => {
        searchParamsState.value = 'highlightId=missing'; resolvedTargetState.error = true;
        const view = render(<ReaderView content={mockContent} />);
        expect(screen.getByText('Could not load this saved passage. Please retry.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Retry saved passage' })).toBeInTheDocument();
        resolvedTargetState.error = false; resolvedTargetState.data = null;
        view.rerender(<ReaderView content={mockContent} />);
        expect(screen.getByText('This saved passage was deleted or is no longer accessible.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Retry saved passage' })).not.toBeInTheDocument();
    });

    it.each([
        { desktop: true, reducedMotion: true }, { desktop: false, reducedMotion: true },
        { desktop: true, reducedMotion: false }, { desktop: false, reducedMotion: false },
    ])('keeps the highlight target and only skips animation waits in reduced mode ($desktop/$reducedMotion)', async ({ desktop, reducedMotion }) => {
        try {
            vi.mocked(useMediaQuery).mockReturnValue(desktop);
            vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reducedMotion }));
            vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 400, 200, 24));
            highlightsState.value = [{ id: 'motion-target', user_id: 'owner', content_item_id: mockContent.id,
                segment_id: 'seg-1', highlighted_text: 'Body 1', note_body: 'Unchanged thought', color: 'yellow',
                anchor_start: 0, anchor_end: 6, created_at: '2026-11-07T00:00:00Z', updated_at: null,
                content_item: null, segment: null }];
            const { container } = render(<ReaderView content={mockContent} />);
            await waitFor(() => expect(notesDrawerSpy).toHaveBeenCalled());
            vi.useFakeTimers();
            act(() => { void notesDrawerSpy.mock.lastCall?.[0]?.onHighlightJump('motion-target'); });
            await act(async () => { await vi.advanceTimersByTimeAsync(130); });
            if (!reducedMotion) {
                expect(window.scrollTo).not.toHaveBeenCalled();
                fireEvent.transitionEnd(container.querySelector('[data-reader-segment-panel]')!);
                await act(async () => { await vi.advanceTimersByTimeAsync(35); });
            }
            expect(window.scrollTo).toHaveBeenCalledWith({ top: desktop ? 300 : 280, behavior: reducedMotion ? 'auto' : 'smooth' });
            expect(container.querySelector('mark[data-id="motion-target"]')).toHaveAttribute('data-highlight-spotlight', 'true');
        } finally { vi.useRealTimers(); }
    });

    it.each([
        { desktop: false, markTop: 320, expectedTop: 200 },
        { desktop: true, markTop: 520, expectedTop: 360 },
        { desktop: true, markTop: 1660, expectedTop: 1540 },
    ])('waits for expansion and keeps the intended drawer target on desktop=$desktop at $markTop', async ({ desktop, markTop, expectedTop }) => {
        vi.mocked(useMediaQuery).mockReturnValue(desktop);
        highlightsState.value = [
            {
                id: 'highlight-1',
                user_id: 'user-1',
                content_item_id: 'test-item-1',
                segment_id: 'seg-2',
                highlighted_text: 'Body 2',
                note_body: null,
                color: 'yellow',
                anchor_start: 0,
                anchor_end: 6,
                created_at: '2026-03-11T12:00:00.000Z',
                updated_at: null,
                content_item: null,
                segment: null,
            },
        ];

        const scrollToSpy = vi.fn();
        window.scrollTo = scrollToSpy;

        const contentWithSecondSegment = {
            ...mockContent,
            segments: [
                ...mockContent.segments,
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: null,
                    end_time_sec: null,
                },
            ],
        } as ContentItemWithSegments;

        const { container } = render(<ReaderView content={contentWithSecondSegment} />);

        await waitFor(() => {
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBeNull();
        });

        let jumpPromise: Promise<void> | undefined;
        act(() => {
            jumpPromise = notesDrawerSpy.mock.lastCall?.[0]?.onHighlightJump('highlight-1');
        });

        await waitFor(() => {
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.expandedSegmentId).toBe('seg-2');
        });

        const segmentNode = container.querySelector<HTMLElement>('[data-reader-segment-id="seg-2"]');
        expect(segmentNode).not.toBeNull();
        segmentNode!.getBoundingClientRect = vi.fn(() => ({
            x: 0,
            y: 460,
            top: 460,
            bottom: 620,
            left: 0,
            right: 600,
            width: 600,
            height: 160,
            toJSON: () => ({}),
        } as DOMRect));

        const mark = container.querySelector<HTMLElement>('mark[data-id="highlight-1"]');
        expect(mark).not.toBeNull();
        mark!.getBoundingClientRect = vi.fn(() => ({
            x: 0,
            y: markTop,
            top: markTop,
            bottom: markTop + 20,
            left: 0,
            right: 180,
            width: 180,
            height: 20,
            toJSON: () => ({}),
        } as DOMRect));

        expect(scrollToSpy).not.toHaveBeenCalled();

        const panel = container.querySelector<HTMLElement>('[data-reader-segment-id="seg-2"] [data-reader-segment-panel="true"]');
        expect(panel).not.toBeNull();

        act(() => {
            panel!.dispatchEvent(new TransitionEvent('transitionend', { bubbles: true }));
        });

        await act(async () => {
            await jumpPromise;
        });

        expect(scrollToSpy).toHaveBeenCalledWith({
            top: expectedTop,
            behavior: 'smooth',
        });
        expect(mark).toHaveAttribute('data-highlight-spotlight', 'true');
    });

    it('returns focus without scrolling to the actual triggering mark, including after a second highlight', () => {
        realAccordionState.value = true;
        progressState.value = { lastSegmentIndex: 0 };
        highlightsState.value = ['Body', '1'].map((quote, index) => ({
            id: `highlight-${index}`, user_id: 'user-1', content_item_id: mockContent.id,
            segment_id: 'seg-1', highlighted_text: quote, note_body: 'Thought', color: 'blue',
            anchor_start: index === 0 ? 0 : 5, anchor_end: index === 0 ? 4 : 6,
            created_at: null, updated_at: null, content_item: null, segment: null,
        }));
        const { container } = render(<ReaderView content={mockContent} />);
        for (const id of ['highlight-0', 'highlight-1']) {
            const mark = container.querySelector<HTMLElement>(`mark[data-id="${id}"]`)!;
            expect(mark).toHaveAttribute('tabindex', '-1');
            fireEvent.click(mark);
            vi.mocked(window.scrollTo).mockClear();
            fireEvent.click(screen.getByRole('button', { name: 'Dismiss read-only note' }));
            expect(document.activeElement).toBe(mark);
            expect(window.scrollTo).not.toHaveBeenCalled();
            expect(screen.queryByTestId('floating-highlight-mode')).not.toBeInTheDocument();
        }
    });

    it.each([
        ['short visible quote', [{ top: 160, bottom: 180 }], false],
        ['long visible quote', [{ top: 160, bottom: 220 }, { top: 220, bottom: 600 }], false],
        ['quote partly above the header', [{ top: 40, bottom: 90 }], true],
        ['quote partly below the viewport', [{ top: 650, bottom: 850 }], true],
        ['quote taller than the viewport', [{ top: 140, bottom: 1300 }], true],
        ['second inline fragment is outside the viewport', [{ top: 140, bottom: 180 }, { top: 780, bottom: 820 }], true],
    ])('preserves only fully visible drawer quotations: %s', async (_name, rects, shouldScroll) => {
        vi.mocked(useMediaQuery).mockReturnValue(false);
        highlightsState.value = [{
            id: 'highlight-1', user_id: 'user-1', content_item_id: mockContent.id,
            segment_id: 'seg-1', highlighted_text: 'Body 1', note_body: 'Thought', color: 'blue',
            anchor_start: 0, anchor_end: 6, created_at: null, updated_at: null, content_item: null, segment: null,
        }];
        progressState.value = { lastSegmentIndex: 0 };
        const { container } = render(<><header data-testid="mobile-header" /><ReaderView content={mockContent} /></>);
        const mark = container.querySelector<HTMLElement>('mark[data-id="highlight-1"]')!;
        const bounds = rects.map(rect => ({ ...rect, left: 20, right: 200, width: 180, height: rect.bottom - rect.top, x: 20, y: rect.top, toJSON: () => ({}) } as DOMRect));
        mark.getClientRects = vi.fn(() => bounds as unknown as DOMRectList);
        mark.getBoundingClientRect = vi.fn(() => bounds[0]);
        screen.getByTestId('mobile-header').getBoundingClientRect = vi.fn(() => ({ bottom: 56 } as DOMRect));
        vi.mocked(window.scrollTo).mockClear();

        await act(async () => { await notesDrawerSpy.mock.lastCall?.[0]?.onHighlightJump('highlight-1'); });

        expect(window.scrollTo).toHaveBeenCalledTimes(shouldScroll ? 1 : 0);
        if (shouldScroll) expect(window.scrollTo).toHaveBeenCalledWith({ top: Math.max(0, bounds[0].top - 120), behavior: 'smooth' });
        expect(mark).toHaveAttribute('data-highlight-spotlight', 'true');
    });

    it('mounts the themed interactive portal outside animated reader ancestors and removes it on navigation', () => {
        const { unmount } = render(<ReaderView content={mockContent} />);
        const portalRoot = document.body.querySelector(':scope > .reader-light');
        expect(portalRoot).toBeInTheDocument();
        expect(portalRoot).not.toHaveAttribute('aria-hidden');
        unmount();
        expect(portalRoot).not.toBeInTheDocument();
    });

    it('keeps clicked desktop controls open when pointer movement requests another preview', () => {
        highlightsState.value = [{
            id: 'highlight-1', user_id: 'user-1', content_item_id: 'test-item-1', segment_id: 'seg-1',
            highlighted_text: 'Body 1', note_body: 'Saved thought', color: 'yellow', anchor_start: 0,
            anchor_end: 6, created_at: null, updated_at: null, content_item: null, segment: null,
        }];
        render(<ReaderView content={mockContent} />);
        const position = { top: 12, left: 34, width: 56, height: 18 };
        act(() => segmentAccordionSpy.mock.lastCall?.[0].onHighlightPreview('highlight-1', position));
        expect(screen.getByTestId('floating-highlight-mode')).toHaveTextContent('preview');
        const stalePreviewEnd = segmentAccordionSpy.mock.lastCall?.[0].onHighlightPreviewEnd;
        fireEvent.click(screen.getByTestId('activate-highlight'));
        expect(screen.getByTestId('floating-highlight-mode')).toHaveTextContent('full');
        act(() => segmentAccordionSpy.mock.lastCall?.[0].onHighlightPreview('highlight-1', position));
        expect(screen.getByTestId('floating-highlight-mode')).toHaveTextContent('full');
        vi.useFakeTimers();
        try {
            act(() => { stalePreviewEnd(); vi.advanceTimersByTime(151); });
            expect(screen.getByTestId('floating-highlight-mode')).toHaveTextContent('full');
        } finally { vi.useRealTimers(); }
    });

    it('opens the notes drawer to a tapped inline highlight on mobile', async () => {
        vi.mocked(useMediaQuery).mockReturnValue(false);
        highlightsState.value = [
            {
                id: 'highlight-1',
                user_id: 'user-1',
                content_item_id: 'test-item-1',
                segment_id: 'seg-1',
                highlighted_text: 'Body 1',
                note_body: 'Mobile note',
                color: 'yellow',
                anchor_start: 0,
                anchor_end: 6,
                created_at: '2026-03-11T12:00:00.000Z',
                updated_at: null,
                content_item: null,
                segment: null,
            },
        ];

        render(<ReaderView content={mockContent} />);

        fireEvent.click(screen.getByTestId('activate-highlight'));

        await waitFor(() => {
            expect(notesDrawerSpy).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    activeHighlightId: 'highlight-1',
                    isOpen: true,
                })
            );
            expect(screen.getByTestId('mock-notes-drawer')).toHaveTextContent('open');
        });
    });

    it('expands the matching deep-mode segment when playback time changes', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
            expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-2');
        });
    });

    it('highlights the narrated segment while audio is actively playing', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('none');

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-2');
        });

        fireEvent.click(screen.getByTestId('pause-audio'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('none');
        });
    });

    const timedPassages = {
        ...mockContent, audio_url: 'https://example.com/audio.mp3',
        segments: [0, 1, 2].map(i => ({
            ...mockContent.segments[0], id: 'seg-' + (i + 1), order_index: i, start_time_sec: i * 30, end_time_sec: (i + 1) * 30,
        })),
    };

    it('holds a selection across a boundary while listening progress advances until explicit Follow', () => {
        render(<ReaderView content={timedPassages} />);
        fireEvent.click(screen.getByTestId('sync-audio-seg-1'));
        const toolbar = screen.getByTestId('mock-text-toolbar');
        fireEvent.pointerDown(toolbar);
        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');
        fireEvent.pointerUp(toolbar);
        fireEvent.click(screen.getByTestId('sync-audio-seg-3'));
        expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-3');
        expect(segmentAccordionSpy.mock.lastCall?.[0].completedSegments.has('seg-2')).toBe(true);
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');
        expect(segmentAccordionSpy.mock.lastCall?.[0].scrollRequest).toBeNull();
        fireEvent.click(screen.getByTestId('resume-audio-follow'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-3');
    });

    it('continues following after a cancelled pointer gesture with no selection', () => {
        render(<ReaderView content={timedPassages} />);
        fireEvent.click(screen.getByTestId('sync-audio-seg-1'));
        const toolbar = screen.getByTestId('mock-text-toolbar');
        fireEvent.pointerDown(toolbar);
        fireEvent.pointerCancel(toolbar);
        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
        expect(readerHeroHeaderSpy.mock.lastCall?.[0].showResumeAudioFollow).toBe(false);
    });

    it('keeps the drawer destination expanded while narration continues elsewhere', async () => {
        highlightsState.value = [{
            id: 'h1', user_id: 'user-1', content_item_id: mockContent.id, segment_id: 'seg-1',
            highlighted_text: 'Body 1', note_body: 'Thought', color: 'blue', anchor_start: 0, anchor_end: 6,
            created_at: null, updated_at: null, content_item: null, segment: null,
        }];
        render(<ReaderView content={timedPassages} />);
        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
        let jump: Promise<boolean> | undefined;
        act(() => { jump = notesDrawerSpy.mock.lastCall?.[0].onHighlightJump('h1'); });
        await act(async () => { expect(await jump).toBe(true); });
        fireEvent.click(screen.getByTestId('sync-audio-seg-3'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');
        expect(readerHeroHeaderSpy.mock.lastCall?.[0].showResumeAudioFollow).toBe(true);
    });

    it('requests accordion-managed scroll while follow audio is enabled', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBe('seg-2');
            expect(latestProps?.scrollRequest).toEqual(expect.objectContaining({
                segmentId: 'seg-2',
                initialScrollY: expect.any(Number),
                requestId: 1,
            }));
        });
    });

    it('keeps the page in place after a hero seek until Follow audio is chosen', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                { id: 'seg-1', item_id: 'item-1', order_index: 0, title: 'Segment 1', markdown_body: 'Body 1', start_time_sec: 0, end_time_sec: 30 },
                { id: 'seg-2', item_id: 'item-1', order_index: 1, title: 'Segment 2', markdown_body: 'Body 2', start_time_sec: 30, end_time_sec: 60 },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);
        fireEvent.click(screen.getByTestId('sync-audio-seg-1'));

        await waitFor(() => {
            expect(segmentAccordionSpy.mock.lastCall?.[0]?.scrollRequest?.segmentId).toBe('seg-1');
        });

        act(() => {
            readerHeroHeaderSpy.mock.lastCall?.[0]?.onAudioTimeChange?.(35, {
                durationSec: 60,
                isEnded: false,
                source: 'hero-seek',
            });
        });

        const accordionProps = segmentAccordionSpy.mock.lastCall?.[0];
        expect(accordionProps?.expandedSegmentId).toBe('seg-1');
        expect(accordionProps?.scrollRequest).toBeNull();
        expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-2');
        expect(readerHeroHeaderSpy.mock.lastCall?.[0]?.showResumeAudioFollow).toBe(true);

        act(() => {
            readerHeroHeaderSpy.mock.lastCall?.[0]?.onAudioTimeChange?.(40, {
                durationSec: 60,
                isEnded: false,
            });
        });
        expect(segmentAccordionSpy.mock.lastCall?.[0]?.scrollRequest).toBeNull();

        fireEvent.click(screen.getByTestId('resume-audio-follow'));
        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBe('seg-2');
            expect(latestProps?.scrollRequest?.segmentId).toBe('seg-2');
        });
    });

    it('restores the saved local audio position and expands the matching segment on return', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        localStorage.setItem(audioResumeKey('guest', 'test-item-1'), JSON.stringify({
            currentTimeSec: 35,
            lastUpdatedAt: '2026-04-07T12:00:00.000Z',
            audioSource: 'https://example.com/audio.mp3',
        }));

        render(<ReaderView content={timedContent} />);

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 35,
            }));
        });
    });

    it('leaves guest playback in guest storage on sign-in', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        localStorage.setItem(audioResumeKey('guest', 'test-item-1'), JSON.stringify({
            currentTimeSec: 35,
            lastUpdatedAt: '2026-04-07T12:00:00.000Z',
            audioSource: 'https://example.com/audio.mp3',
        }));

        const { rerender } = render(<ReaderView content={timedContent} />);

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
        });

        storageScopeState.value = 'user:user-a';
        rerender(<ReaderView content={timedContent} />);

        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');
        expect(localStorageState.has(audioResumeKey('user:user-a', 'test-item-1'))).toBe(false);
        expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(true);
        // A final save belongs to the departing guest. The incoming reader starts clean.
        expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({ initialAudioTimeSec: 0 }));
    });

    it('marks fully passed segments as completed when audio playback advances', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(1);
            expect(latestAccordionProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-2')).toBe(false);
        });

        fireEvent.click(screen.getByTestId('sync-audio-seg-3'));

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(2);
            expect(latestAccordionProps?.completedSegments.has('seg-2')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-3')).toBe(false);
        });
    });

    it('ignores a saved audio resume point when it belongs to an older narration asset', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio-v2.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        localStorage.setItem(audioResumeKey('guest', 'test-item-1'), JSON.stringify({
            currentTimeSec: 35,
            lastUpdatedAt: '2026-04-07T12:00:00.000Z',
            audioSource: 'https://example.com/audio-v1.mp3',
        }));

        render(<ReaderView content={timedContent} />);

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');
            expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(false);
            expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({
                initialAudioTimeSec: 0,
            }));
        });
    });

    it('restores only the incoming account playhead on direct switch and logout', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        storageScopeState.value = 'user:user-b';
        localStorage.setItem(audioResumeKey('user:user-a', 'test-item-1'), JSON.stringify({
            currentTimeSec: 12, lastUpdatedAt: '2026-04-07T12:00:00.000Z', audioSource: timedContent.audio_url,
        }));
        const { rerender } = render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
        });

        storageScopeState.value = 'user:user-a';
        rerender(<ReaderView content={timedContent} />);

        expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({ initialAudioTimeSec: 12 }));
        expect(JSON.parse(localStorageState.get(audioResumeKey('user:user-a', 'test-item-1'))!)).toMatchObject({ currentTimeSec: 12 });
        storageScopeState.value = 'guest';
        rerender(<ReaderView content={timedContent} />);
        expect(readerHeroHeaderSpy).toHaveBeenLastCalledWith(expect.objectContaining({ initialAudioTimeSec: 0 }));
        expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(false);
    });

    it('lets manual segment browsing pause audio follow without hiding the playing segment cue', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');
        });

        await act(async () => {
            await new Promise((resolve) => window.setTimeout(resolve, 320));
        });
        vi.mocked(window.scrollTo).mockClear();

        fireEvent.click(screen.getByTestId('manual-open-seg-1'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');
            expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-2');
        });

        fireEvent.click(screen.getByTestId('sync-audio-seg-3'));

        await act(async () => {
            await new Promise((resolve) => window.setTimeout(resolve, 320));
        });

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');
        });
        expect(window.scrollTo).not.toHaveBeenCalled();

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            expect(latestHeroProps?.segmentsCompleted).toBe(2);
        });

        fireEvent.click(screen.getByTestId('resume-audio-follow'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-3');
            expect(screen.getByTestId('mock-active-audio-segment')).toHaveTextContent('seg-3');
        });
    });

    it('requests accordion-managed scroll when follow audio is resumed explicitly', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');

        fireEvent.click(screen.getByTestId('manual-open-seg-1'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');

        fireEvent.click(screen.getByTestId('sync-audio-seg-3'));
        expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-1');

        fireEvent.click(screen.getByTestId('resume-audio-follow'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBe('seg-3');
            expect(latestProps?.scrollRequest).toEqual(expect.objectContaining({
                segmentId: 'seg-3',
                initialScrollY: expect.any(Number),
                requestId: 2,
            }));
        });
    });

    it('keeps sections collapsed when audio sync has no narration timings', async () => {
        render(<ReaderView content={{ ...mockContent, audio_url: 'https://example.com/audio.mp3' }} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-1'));

        await waitFor(() => {
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');
        });
    });

    it('opens and scrolls to the first section when audio playback starts', async () => {
        render(<ReaderView content={{ ...mockContent, audio_url: 'https://example.com/audio.mp3' }} />);

        fireEvent.click(screen.getByTestId('start-audio'));

        await waitFor(() => {
            const latestProps = segmentAccordionSpy.mock.lastCall?.[0];
            expect(latestProps?.expandedSegmentId).toBe('seg-1');
            expect(latestProps?.scrollRequest).toEqual(expect.objectContaining({
                segmentId: 'seg-1',
                initialScrollY: expect.any(Number),
            }));
        });
    });

    it('saves reading progress when audio playback covers a completed segment boundary', async () => {
        vi.useFakeTimers();

        try {
            const timedContent = {
                ...mockContent,
                audio_url: 'https://example.com/audio.mp3',
                segments: [
                    {
                        id: 'seg-1',
                        item_id: 'item-1',
                        order_index: 0,
                        title: 'Segment 1',
                        markdown_body: 'Body 1',
                        start_time_sec: 0,
                        end_time_sec: 30,
                    },
                    {
                        id: 'seg-2',
                        item_id: 'item-1',
                        order_index: 1,
                        title: 'Segment 2',
                        markdown_body: 'Body 2',
                        start_time_sec: 30,
                        end_time_sec: 60,
                    },
                ],
            } as ContentItemWithSegments;

            render(<ReaderView content={timedContent} />);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000);
            });
            saveReadingProgressMock.mockClear();

            fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('seg-2');

            await act(async () => {
                await vi.advanceTimersByTimeAsync(1000);
            });

            expect(saveReadingProgressMock).toHaveBeenCalledWith(
                'test-item-1',
                expect.objectContaining({
                    completed: ['seg-1'],
                    isCompleted: false,
                    maxSegmentIndex: 0,
                })
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it('flushes pending reading progress when the reader unmounts before the debounce completes', async () => {
        vi.useFakeTimers();

        try {
            const { unmount } = render(<ReaderView content={mockContent} />);

            fireEvent.click(screen.getByTestId('manual-open-seg-1'));

            expect(saveReadingProgressMock).not.toHaveBeenCalled();

            unmount();

            expect(saveReadingProgressMock).toHaveBeenCalledWith(
                'test-item-1',
                expect.objectContaining({
                    completed: [],
                    isCompleted: false,
                    maxSegmentIndex: 0,
                })
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it('persists a local audio resume point while playback advances', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));

        await waitFor(() => {
            expect(JSON.parse(localStorageState.get(audioResumeKey('guest', 'test-item-1')) || '{}')).toEqual(
                expect.objectContaining({
                    currentTimeSec: 35,
                    audioSource: 'https://example.com/audio.mp3',
                })
            );
        });
    });

    it('clears the local audio resume point once playback reaches the end', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-seg-2'));
        await waitFor(() => {
            expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(true);
        });

        fireEvent.click(screen.getByTestId('sync-audio-ended'));

        await waitFor(() => {
            expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(false);
        });
    });

    it('marks all segments completed when playback ends even if final currentTime is slightly below the last boundary', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
                {
                    id: 'seg-2',
                    item_id: 'item-1',
                    order_index: 1,
                    title: 'Segment 2',
                    markdown_body: 'Body 2',
                    start_time_sec: 30,
                    end_time_sec: 60,
                },
                {
                    id: 'seg-3',
                    item_id: 'item-1',
                    order_index: 2,
                    title: 'Segment 3',
                    markdown_body: 'Body 3',
                    start_time_sec: 60,
                    end_time_sec: 90,
                },
            ],
        } as ContentItemWithSegments;

        render(<ReaderView content={timedContent} />);

        fireEvent.click(screen.getByTestId('sync-audio-ended-short'));

        await waitFor(() => {
            const latestHeroProps = readerHeroHeaderSpy.mock.lastCall?.[0];
            const latestAccordionProps = segmentAccordionSpy.mock.lastCall?.[0];

            expect(latestHeroProps?.segmentsCompleted).toBe(3);
            expect(latestAccordionProps?.completedSegments.has('seg-1')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-2')).toBe(true);
            expect(latestAccordionProps?.completedSegments.has('seg-3')).toBe(true);
        });
    });

    it('removes malformed local audio resume payloads during restore', async () => {
        const timedContent = {
            ...mockContent,
            audio_url: 'https://example.com/audio.mp3',
            segments: [
                {
                    id: 'seg-1',
                    item_id: 'item-1',
                    order_index: 0,
                    title: 'Segment 1',
                    markdown_body: 'Body 1',
                    start_time_sec: 0,
                    end_time_sec: 30,
                },
            ],
        } as ContentItemWithSegments;

        localStorageState.set(audioResumeKey('guest', 'test-item-1'), '{broken-json');

        render(<ReaderView content={timedContent} />);

        await waitFor(() => {
            expect(localStorageState.has(audioResumeKey('guest', 'test-item-1'))).toBe(false);
            expect(screen.getByTestId('mock-segment-accordion')).toHaveTextContent('none');
        });
    });
});
