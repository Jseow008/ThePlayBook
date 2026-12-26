import { act, render, screen, fireEvent } from '@testing-library/react';
import { getTrimmedSelection } from '@/components/reader/selection-utils';
import { verifiedPassage } from '@/lib/server/reader-passage';
import { SegmentAccordion } from '@/components/reader/SegmentAccordion';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { vi } from 'vitest';
import type { SegmentFull } from '@/types/domain';

vi.mock('@/hooks/useReaderSettings', () => ({
    useReaderSettings: () => ({
        fontSize: 'medium',
        fontFamily: 'sans',
        lineHeight: 'default',
    }),
}));

vi.mock('@/hooks/useMediaQuery', () => ({
    useMediaQuery: vi.fn(() => true),
}));

describe.each([false, true])('SegmentAccordion (reducedMotion=%s)', (reducedMotion) => {
    const mockedUseMediaQuery = vi.mocked(useMediaQuery);

    const mockSegments: SegmentFull[] = [
        {
            id: 'seg-1',
            item_id: 'item-1',
            order_index: 0,
            title: 'Introduction',
            markdown_body: 'Alpha Beta Alpha',
            start_time_sec: null,
            end_time_sec: null,
        },
        {
            id: 'seg-2',
            item_id: 'item-1',
            order_index: 1,
            title: 'Chapter 1',
            markdown_body: 'Alpha **Beta** Gamma',
            start_time_sec: null,
            end_time_sec: null,
        },
    ];

    const defaultProps = {
        segments: mockSegments,
        completedSegments: new Set(['seg-1']),
        onSegmentOpen: vi.fn(),
        onSegmentComplete: vi.fn(),
        onSegmentIncomplete: vi.fn(),
        onHighlightActivate: vi.fn(),
        highlights: [],
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockedUseMediaQuery.mockReturnValue(true);
        window.scrollTo = vi.fn();
        vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reducedMotion }));
    });

    afterEach(() => vi.unstubAllGlobals());

    it.each([true, false])('selects a tapped sentence without saving it or overriding a drag (desktop=%s)', async (desktop) => {
        mockedUseMediaQuery.mockReturnValue(desktop);
        const { container } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" />);
        const p = container.querySelector('[data-segment-id="seg-2"] p')!;
        const selection = window.getSelection()!;
        selection.removeAllRanges();
        vi.useFakeTimers();
        try {
            Object.defineProperty(document, "caretPositionFromPoint", { configurable: true,
                value: () => ({ offsetNode: p.firstChild, offset: 2 }) });
            Object.defineProperty(Range.prototype, "getClientRects", { configurable: true,
                value: () => [{ left: 0, top: 0, right: 200, bottom: 28 }] });
            const tap = () => {
                fireEvent.pointerDown(p, { clientX: 10, clientY: 10 });
                fireEvent.click(p, { clientX: 10, clientY: 10, detail: 1 });
            };
            tap();
            fireEvent.scroll(window);
            await act(async () => { await vi.advanceTimersByTimeAsync(250); });
            expect(selection.toString()).toBe("Alpha Beta Gamma");
            expect(defaultProps.onHighlightActivate).not.toHaveBeenCalled();
            selection.removeAllRanges();
            tap();
            fireEvent.wheel(window);
            await act(async () => { await vi.advanceTimersByTimeAsync(250); });
            expect(selection.isCollapsed).toBe(true);
            tap();
            const range = document.createRange();
            range.selectNodeContents(p.querySelector("strong")!);
            selection.addRange(range);
            await act(async () => { await vi.advanceTimersByTimeAsync(250); });
            expect(selection.toString()).toBe("Beta");
        } finally {
            selection.removeAllRanges();
            Reflect.deleteProperty(document, "caretPositionFromPoint");
            Reflect.deleteProperty(Range.prototype, "getClientRects");
            vi.useRealTimers();
        }
    });

    it.each([true, false])('keeps Follow and focus while only reduced mode skips the transition wait (desktop=%s)', async (desktop) => {
        vi.useFakeTimers();
        try {
            mockedUseMediaQuery.mockReturnValue(desktop);
            const { container } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2"
                scrollRequest={{ segmentId: 'seg-2', initialScrollY: 500, requestId: 10, explicitFollow: true, focusAfterScroll: true }} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(35); });
            if (!reducedMotion) {
                expect(window.scrollTo).not.toHaveBeenCalled();
                fireEvent.transitionEnd(container.querySelector('[data-reader-segment-id="seg-2"] [data-reader-segment-panel]')!);
            }
            expect(window.scrollTo).toHaveBeenCalledTimes(1);
            expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: reducedMotion ? 'auto' : 'smooth' }));
            expect(screen.getByText('Chapter 1').closest('button')).toHaveFocus();
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(window.scrollTo).toHaveBeenCalledTimes(1);
        } finally { vi.useRealTimers(); }
    });

    it.each(['wheel', 'touchmove', 'keydown'])('cancels Follow during layout settling on %s', async (input) => {
        vi.useFakeTimers();
        try {
            render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2"
                scrollRequest={{ segmentId: 'seg-2', initialScrollY: 500, requestId: 11, explicitFollow: true, focusAfterScroll: true }} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(17); });
            if (input === 'keydown') fireEvent.keyDown(window, { key: 'PageDown' });
            else fireEvent(window, new Event(input));
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(window.scrollTo).not.toHaveBeenCalled();
            expect(screen.getByText('Chapter 1').closest('button')).not.toHaveFocus();
        } finally { vi.useRealTimers(); }
    });

    it('only scrolls and focuses the latest section when a pending request is replaced', async () => {
        vi.useFakeTimers();
        try {
            const { container, rerender } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-1"
                scrollRequest={{ segmentId: 'seg-1', initialScrollY: 0, requestId: 20, focusAfterScroll: true }} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(17); });
            rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2"
                scrollRequest={{ segmentId: 'seg-2', initialScrollY: 0, requestId: 21, focusAfterScroll: true }} />);
            const target = container.querySelector('[data-reader-segment-id="seg-2"]')!;
            target.getBoundingClientRect = vi.fn().mockReturnValue({ top: 240 });
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(window.scrollTo).toHaveBeenCalledTimes(1);
            expect(window.scrollTo).toHaveBeenCalledWith({ top: 140, behavior: reducedMotion ? 'auto' : 'smooth' });
            expect(screen.getByText('Chapter 1').closest('button')).toHaveFocus();
        } finally { vi.useRealTimers(); }
    });

    it('does not pull an ordinary reader back after their scroll position changes', async () => {
        vi.useFakeTimers();
        try {
            render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2"
                scrollRequest={{ segmentId: 'seg-2', initialScrollY: 500, requestId: 22, focusAfterScroll: true }} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(window.scrollTo).not.toHaveBeenCalled();
            expect(screen.getByText('Chapter 1').closest('button')).not.toHaveFocus();
        } finally { vi.useRealTimers(); }
    });

    it('cancels a pending scroll when unmounted', async () => {
        vi.useFakeTimers();
        try {
            const { unmount } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2"
                scrollRequest={{ segmentId: 'seg-2', initialScrollY: 0, requestId: 23, focusAfterScroll: true }} />);
            await act(async () => { await vi.advanceTimersByTimeAsync(17); });
            unmount();
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(window.scrollTo).not.toHaveBeenCalled();
        } finally { vi.useRealTimers(); }
    });

    it('defers unopened markdown and retains visited text after collapsing', () => {
        const { rerender } = render(<SegmentAccordion {...defaultProps} expandedSegmentId={null} />);
        expect(screen.queryByText('Alpha Beta Alpha')).not.toBeInTheDocument();
        rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-1" />);
        expect(screen.getByText('Alpha Beta Alpha')).toBeInTheDocument();
        rerender(<SegmentAccordion {...defaultProps} expandedSegmentId={null} />);
        expect(screen.getByText('Alpha Beta Alpha')).toBeInTheDocument();
    });

    it('renders all segment titles', () => {
        render(<SegmentAccordion {...defaultProps} />);
        expect(screen.getByRole('heading', { level: 2, name: 'Sections' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: 'Introduction' })).toBeInTheDocument();
        expect(screen.getByText('Introduction')).toBeInTheDocument();
        expect(screen.getByText('Chapter 1')).toBeInTheDocument();
    });

    it('ignores keyboard navigation when there are no segments', () => {
        const onSegmentOpen = vi.fn();

        render(
            <SegmentAccordion
                {...defaultProps}
                segments={[]}
                completedSegments={new Set()}
                onSegmentOpen={onSegmentOpen}
            />
        );

        expect(() => {
            fireEvent.keyDown(window, { key: 'ArrowRight' });
            fireEvent.keyDown(window, { key: 'ArrowLeft' });
        }).not.toThrow();
        expect(onSegmentOpen).not.toHaveBeenCalled();
    });

    it('marks completed segments', () => {
        render(<SegmentAccordion {...defaultProps} />);

        const firstSegmentBadge = screen.getByText('Introduction').closest('button')?.querySelector('.text-green-400, .bg-green-500\\/15');
        expect(firstSegmentBadge).not.toBeNull();
        expect(screen.getByText('01')).toBeInTheDocument();
        expect(screen.getByText('Completed')).toBeInTheDocument();
        expect(screen.getByText('02')).toBeInTheDocument();
    });

    it.each([true, false])('focuses the next header after keyboard Continue (desktop=%s)', async (desktop) => {
        vi.useFakeTimers();
        try {
            mockedUseMediaQuery.mockReturnValue(desktop);
            render(<SegmentAccordion {...defaultProps} />);
            fireEvent.click(screen.getByText('Introduction').closest('button')!);
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            const continueButton = screen.getByRole('button', { name: 'Continue' });
            continueButton.focus();
            fireEvent.click(continueButton, { detail: 0 });
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            const nextHeader = screen.getByText('Chapter 1').closest('button')!;
            expect(nextHeader).toHaveAttribute('aria-expanded', 'true');
            expect(nextHeader).toHaveFocus();
            expect(defaultProps.onSegmentComplete).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('does not move keyboard focus after pointer Continue', async () => {
        vi.useFakeTimers();
        try {
            render(<SegmentAccordion {...defaultProps} />);
            fireEvent.click(screen.getByText('Introduction').closest('button')!);
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            fireEvent.click(screen.getByRole('button', { name: 'Continue' }), { detail: 1 });
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            expect(screen.getByText('Chapter 1').closest('button')).not.toHaveFocus();
        } finally {
            vi.useRealTimers();
        }
    });

    it('calls onSegmentOpen when a segment is clicked', () => {
        render(<SegmentAccordion {...defaultProps} />);
        const firstSegment = screen.getByText('Introduction').closest('button');
        fireEvent.click(firstSegment!);

        expect(defaultProps.onSegmentOpen).toHaveBeenCalledWith('seg-1', 0);
    });

    it('still scrolls after a manually opened section expands', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;
            render(<SegmentAccordion {...defaultProps} />);

            fireEvent.click(screen.getByText('Introduction').closest('button')!);
            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ behavior: reducedMotion ? 'auto' : 'smooth' }));
        } finally {
            vi.useRealTimers();
        }
    });

    it('labels the continue action as completing the current section', () => {
        render(<SegmentAccordion {...defaultProps} completedSegments={new Set()} expandedSegmentId="seg-1" />);

        const completeButton = screen.getByRole('button', { name: 'Mark complete and continue' });
        expect(completeButton).toBeInTheDocument();
        expect(completeButton).toHaveClass('border-primary/35', 'bg-primary/10', 'text-primary');
        expect(completeButton).toHaveClass('min-h-11', 'sm:min-h-0');
        expect(completeButton.querySelector('svg')).toBeInTheDocument();
    });

    it('lets a completed section be marked incomplete without completing it again', () => {
        const { rerender } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-1" />);

        expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Mark incomplete' }));
        expect(defaultProps.onSegmentIncomplete).toHaveBeenCalledWith('seg-1', 0);
        expect(defaultProps.onSegmentComplete).not.toHaveBeenCalled();

        rerender(<SegmentAccordion {...defaultProps} completedSegments={new Set()} expandedSegmentId="seg-1" />);
        expect(screen.queryByRole('button', { name: 'Mark incomplete' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Mark complete and continue' })).toBeInTheDocument();
    });

    it.each([
        { desktop: false, order: ['Continue', 'Mark incomplete'] },
        { desktop: true, order: ['Continue', 'Mark incomplete'] },
    ])('keeps completion keyboard order aligned with the viewport (desktop: $desktop)', ({ desktop, order }) => {
        mockedUseMediaQuery.mockReturnValue(desktop);
        render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-1" />);

        const actions = screen.getByRole('button', { name: 'Continue' }).parentElement!;
        expect([...actions.querySelectorAll('button')].map(button => button.textContent)).toEqual(order);
    });

    it('uses Finish Reading on the final section until every section is complete', () => {
        const onFinishReading = vi.fn();

        render(
            <SegmentAccordion
                {...defaultProps}
                completedSegments={new Set(['seg-2'])}
                expandedSegmentId="seg-2"
                onFinishReading={onFinishReading}
            />
        );

        fireEvent.click(screen.getByRole('button', { name: 'Finish Reading' }));

        expect(onFinishReading).toHaveBeenCalledTimes(1);
        expect(defaultProps.onSegmentComplete).not.toHaveBeenCalled();
    });

    it('reserves the selection treatment for unfinished sections outside narration', () => {
        const { rerender } = render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" />);
        expect(screen.getByText('02')).toHaveClass('expanded-section-number');
        rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" activeNarratedSegmentId="seg-2" />);
        expect(screen.getByText('02')).not.toHaveClass('expanded-section-number');
        rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-1" />);
        expect(screen.getByText('01')).not.toHaveClass('expanded-section-number');
        expect(screen.getByText('02')).not.toHaveClass('expanded-section-number');
    });

    it('supports externally controlled expanded segments', () => {
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                expandedSegmentId="seg-2"
            />
        );

        expect(screen.getByText('Chapter 1').closest('button')).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Introduction').closest('button')).toHaveAttribute('aria-expanded', 'false');

        const panels = container.querySelectorAll('[data-reader-segment-panel="true"]');
        expect(panels[0]).toHaveAttribute('aria-hidden', 'true');
        expect(panels[0]).toHaveAttribute('inert');
        expect(panels[1]).toHaveAttribute('aria-hidden', 'false');
        expect(panels[1]).not.toHaveAttribute('inert');
        expect(container.querySelector('.reading-copy.reading-copy-prose.reading-copy-strong')).not.toBeNull();
        expect(container.querySelector('.dark\\:prose-invert')).toBeNull();
    });

    it('uses the accordion transition scheduler for external scroll requests', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;

            const { container } = render(
                <SegmentAccordion
                    {...defaultProps}
                    expandedSegmentId="seg-2"
                    scrollRequest={{
                        segmentId: 'seg-2',
                        initialScrollY: 0,
                        requestId: 1,
                    }}
                />
            );

            const segmentNode = container.querySelector<HTMLElement>('[data-reader-segment-id="seg-2"]');
            expect(segmentNode).not.toBeNull();
            if (!segmentNode) {
                return;
            }

            segmentNode.getBoundingClientRect = vi.fn(() => ({
                x: 0,
                y: 240,
                top: 240,
                bottom: 440,
                left: 0,
                right: 200,
                width: 200,
                height: 200,
                toJSON: () => ({}),
            } as DOMRect));

            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(scrollToSpy).toHaveBeenCalledWith({
                top: 140,
                behavior: reducedMotion ? 'auto' : 'smooth',
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('does not run a queued scroll after its section closes', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;

            const { rerender } = render(
                <SegmentAccordion
                    {...defaultProps}
                    expandedSegmentId="seg-2"
                    scrollRequest={{ segmentId: 'seg-2', initialScrollY: 0, requestId: 1 }}
                />
            );
            rerender(<SegmentAccordion {...defaultProps} expandedSegmentId={null} scrollRequest={null} />);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(scrollToSpy).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([false, true])('explicit Follow tolerates layout scroll movement unless the user intervenes (%s)', async (interrupted) => {
        vi.useFakeTimers();
        try {
            render(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" scrollRequest={{segmentId: 'seg-2', initialScrollY: 500, requestId: 9, explicitFollow: true, focusAfterScroll: true}} />);
            if (interrupted) fireEvent.wheel(window);
            await act(async () => { await vi.advanceTimersByTimeAsync(450); });
            if (interrupted) expect(window.scrollTo).not.toHaveBeenCalled();
            else {
                expect(window.scrollTo).toHaveBeenCalled();
                expect(screen.getByText('Chapter 1').closest('button')).toHaveFocus();
            }
        } finally { vi.useRealTimers(); }
    });

    it('cancels a queued audio-follow scroll when the request is cleared', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;
            const { rerender } = render(
                <SegmentAccordion
                    {...defaultProps}
                    expandedSegmentId="seg-2"
                    scrollRequest={{ segmentId: 'seg-2', initialScrollY: 0, requestId: 1 }}
                />
            );

            rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" scrollRequest={null} />);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(scrollToSpy).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('accepts a new follow request for the same section after a seek', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;
            const request = { segmentId: 'seg-2', initialScrollY: 0, requestId: 1 };
            const { rerender } = render(
                <SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" scrollRequest={request} />
            );
            rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" scrollRequest={null} />);
            rerender(<SegmentAccordion {...defaultProps} expandedSegmentId="seg-2" scrollRequest={request} />);

            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(scrollToSpy).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it('focuses the segment header when an external scroll request asks for focus', async () => {
        vi.useFakeTimers();

        try {
            const scrollToSpy = vi.fn();
            window.scrollTo = scrollToSpy;

            const { container } = render(
                <SegmentAccordion
                    {...defaultProps}
                    expandedSegmentId="seg-2"
                    scrollRequest={{
                        segmentId: 'seg-2',
                        initialScrollY: 0,
                        requestId: 2,
                        focusAfterScroll: true,
                    }}
                />
            );

            const segmentNode = container.querySelector<HTMLElement>('[data-reader-segment-id="seg-2"]');
            expect(segmentNode).not.toBeNull();
            if (!segmentNode) {
                return;
            }

            segmentNode.getBoundingClientRect = vi.fn(() => ({
                x: 0,
                y: 240,
                top: 240,
                bottom: 440,
                left: 0,
                right: 200,
                width: 200,
                height: 200,
                toJSON: () => ({}),
            } as DOMRect));

            await act(async () => {
                await vi.advanceTimersByTimeAsync(450);
            });

            expect(document.activeElement).toBe(screen.getByText('Chapter 1').closest('button'));
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([
        '## Heading\n\nAlpha Beta Alpha',
        'First paragraph.\n\nAlpha Beta Alpha',
        '## Heading\n\nAlpha **Beta** Alpha',
        '## Heading\n\nAlpha <em>Research &amp; Development</em> Alpha',
    ])('preserves a real captured selection when repeated wording follows blocks: %s', (body) => {
        const segments = [{ ...mockSegments[0], markdown_body: body }];
        const { container, rerender } = render(<SegmentAccordion {...defaultProps} segments={segments} expandedSegmentId="seg-1" />);
        const section = container.querySelector<HTMLElement>('[data-segment-id="seg-1"]')!;
        const paragraph = section.querySelectorAll('p')[section.querySelectorAll('p').length - 1];
        const lastText = paragraph.lastChild!;
        const range = document.createRange();
        const start = lastText.textContent!.lastIndexOf('Alpha');
        range.setStart(lastText, start);
        range.setEnd(lastText, start + 5);
        const selection = getTrimmedSelection(range, section)!;
        expect(selection.text).toBe('Alpha');
        expect(verifiedPassage(body, selection)).toBe('Alpha');
        const target = Object.freeze({
            id: 'captured-repeat', user_id: 'user-1', content_revision: null, content_item_id: 'item-1', segment_id: 'seg-1',
            highlighted_text: selection.text, note_body: 'Original thought', color: 'yellow',
            anchor_start: selection.anchorStart, anchor_end: selection.anchorEnd,
            created_at: '2026-10-23T00:00:00Z', updated_at: null, content_item: null, segment: null,
        });
        rerender(<SegmentAccordion {...defaultProps} segments={segments} expandedSegmentId="seg-1" highlights={[target]} />);
        const mark = container.querySelector('mark[data-id="captured-repeat"]')!;
        expect(mark.textContent).toBe('Alpha');
        const markedRange = document.createRange();
        markedRange.selectNodeContents(section);
        markedRange.setEndBefore(mark);
        expect(markedRange.toString().length).toBe(selection.anchorStart);
    });

    it('renders anchored highlights against the correct repeated text occurrence', () => {
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                highlights={[
                    {
                        id: 'highlight-1',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-1',
                        highlighted_text: 'Alpha',
                        note_body: null,
                        color: 'yellow',
                        anchor_start: 11,
                        anchor_end: 16,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Introduction').closest('button')!);

        const mark = container.querySelector('mark[data-id="highlight-1"]');
        expect(mark).not.toBeNull();
        expect(mark?.textContent).toBe('Alpha');

        const paragraphHtml = container.querySelector('[data-segment-id="seg-1"] p')?.innerHTML ?? '';
        expect(paragraphHtml).toMatch(/Alpha Beta <mark[^>]*>Alpha<\/mark>/);
    });

    it('validates DOM positions including Markdown block boundaries', () => {
        const segments: SegmentFull[] = [
            {
                id: 'seg-blocks',
                item_id: 'item-1',
                order_index: 0,
                title: 'Block boundaries',
                markdown_body: '## Heading\n\nFirst sentence.\n\nAnother full sentence.',
                start_time_sec: null,
                end_time_sec: null,
            },
        ];

        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                segments={segments}
                highlights={[
                    {
                        id: 'highlight-blocks',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-blocks',
                        highlighted_text: 'First sentence.',
                        note_body: null,
                        color: 'yellow',
                        // The captured DOM position includes the newline after the heading.
                        anchor_start: 8,
                        anchor_end: 23,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Block boundaries').closest('button')!);

        const marks = Array.from(container.querySelectorAll('mark[data-id="highlight-blocks"]'));
        expect(marks.map((mark) => mark.textContent).join('')).toBe('First sentence.');
    });

    it('preserves matching rendered positions for repeated text after a Markdown block', () => {
        const segments: SegmentFull[] = [
            {
                id: 'seg-repeated-blocks',
                item_id: 'item-1',
                order_index: 0,
                title: 'Repeated block text',
                markdown_body: '## Heading\n\nAlpha Beta Alpha',
                start_time_sec: null,
                end_time_sec: null,
            },
        ];

        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                segments={segments}
                highlights={[
                    {
                        id: 'highlight-repeated-blocks',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-repeated-blocks',
                        highlighted_text: 'Alpha',
                        note_body: null,
                        color: 'yellow',
                        anchor_start: 19,
                        anchor_end: 24,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Repeated block text').closest('button')!);

        const paragraphHtml = container.querySelector('[data-segment-id="seg-repeated-blocks"] p')?.innerHTML ?? '';
        expect(paragraphHtml).toMatch(/Alpha Beta <mark[^>]*>Alpha<\/mark>/);
    });

    it('renders anchor-based highlights across markdown node boundaries', () => {
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                highlights={[
                    {
                        id: 'highlight-2',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-2',
                        highlighted_text: 'Beta Gamma',
                        note_body: 'Cross-node',
                        color: 'blue',
                        anchor_start: 6,
                        anchor_end: 16,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Chapter 1').closest('button')!);

        const marks = Array.from(container.querySelectorAll('mark[data-id="highlight-2"]'));
        expect(marks).toHaveLength(2);
        expect(marks.map((mark) => mark.textContent).join('')).toBe('Beta Gamma');
    });

    it('falls back to legacy text matching when anchors are absent', () => {
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                highlights={[
                    {
                        id: 'legacy-1',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-1',
                        highlighted_text: 'Beta',
                        note_body: null,
                        color: 'yellow',
                        anchor_start: null,
                        anchor_end: null,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Introduction').closest('button')!);

        const mark = container.querySelector('mark[data-id="legacy-1"]');
        expect(mark?.textContent).toBe('Beta');
    });

    it('activates highlight details on mobile tap', () => {
        mockedUseMediaQuery.mockReturnValue(false);

        const onHighlightActivate = vi.fn();
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                onHighlightActivate={onHighlightActivate}
                highlights={[
                    {
                        id: 'highlight-3',
                        user_id: 'user-1',
                        content_revision: null, content_item_id: 'item-1',
                        segment_id: 'seg-1',
                        highlighted_text: 'Alpha',
                        note_body: null,
                        color: 'yellow',
                        anchor_start: 0,
                        anchor_end: 5,
                        created_at: '2026-03-10T00:00:00.000Z',
                        updated_at: null,
                        content_item: null,
                        segment: null,
                    },
                ]}
            />
        );

        fireEvent.click(screen.getByText('Introduction').closest('button')!);
        fireEvent.click(container.querySelector('mark[data-id="highlight-3"]')!);

        expect(onHighlightActivate).toHaveBeenCalledWith(
            'highlight-3',
            expect.objectContaining({
                top: expect.any(Number),
                left: expect.any(Number),
                width: expect.any(Number),
                height: expect.any(Number),
            }),
            container.querySelector('mark[data-id="highlight-3"]')
        );
    });

    it('opens a hover preview on desktop without changing the click interaction', () => {
        const onHighlightPreview = vi.fn();
        const onHighlightPreviewEnd = vi.fn();
        const { container } = render(
            <SegmentAccordion
                {...defaultProps}
                onHighlightPreview={onHighlightPreview}
                onHighlightPreviewEnd={onHighlightPreviewEnd}
                highlights={[{
                    id: 'highlight-preview',
                    user_id: 'user-1',
                    content_revision: null, content_item_id: 'item-1',
                    segment_id: 'seg-1',
                    highlighted_text: 'Alpha',
                    note_body: 'A note',
                    color: 'blue',
                    anchor_start: 0,
                    anchor_end: 5,
                    created_at: '2026-03-10T00:00:00.000Z',
                    updated_at: null,
                    content_item: null,
                    segment: null,
                }]}
            />
        );

        fireEvent.click(screen.getByText('Introduction').closest('button')!);
        const mark = container.querySelector('mark[data-id="highlight-preview"]')!;
        fireEvent.mouseMove(mark);

        expect(onHighlightPreview).toHaveBeenCalledWith(
            'highlight-preview',
            expect.objectContaining({ top: expect.any(Number), left: expect.any(Number) })
        );
        const outsideClick = vi.fn();
        window.addEventListener('click', outsideClick);
        try {
            fireEvent.click(mark);
            expect(defaultProps.onHighlightActivate).toHaveBeenCalledWith(
                'highlight-preview', expect.objectContaining({ top: expect.any(Number) }), mark
            );
            expect(outsideClick).not.toHaveBeenCalled();
        } finally {
            window.removeEventListener('click', outsideClick);
        }
        fireEvent.mouseLeave(mark.closest('[data-segment-id]')!);
        expect(onHighlightPreviewEnd).toHaveBeenCalled();
    });

    it('renders a visible narrated cue when the active audio segment is provided', () => {
        render(
            <SegmentAccordion
                {...defaultProps}
                expandedSegmentId="seg-2"
                activeNarratedSegmentId="seg-2"
            />
        );

        const activeButton = screen.getByText('Chapter 1').closest('button');
        expect(activeButton).toHaveAttribute('aria-current', 'step');
        expect(screen.getByText('Playing now')).toBeInTheDocument();
    });
});
