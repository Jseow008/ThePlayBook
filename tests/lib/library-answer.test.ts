import { describe, expect, it } from 'vitest';
import { selectedPersonalEvidence } from '../helpers/selected-personal-evidence';
import { continuationTopic, interleaveWorks, libraryCandidates, namedLibraryItems, shortRecordReply } from '@/lib/server/library-answer';
import { contextualizeUserQuestion } from '@/lib/server/retrieval-user-context';
import { detectAskIntent } from '@/lib/server/retrieval-generation';
import type { LibrarySourceEvidence } from '@/lib/server/library-evidence';

const source = (contentItemId: string, id: string): LibrarySourceEvidence => ({
    type: 'source_segment', title: 'Sample title', id, evidenceId: 'source_segment:' + id,
    contentItemId, text: 'A source passage.', fingerprint: 'current', score: .9,
});
const sources = [source('one', 'first'), source('one', 'second'), source('two', 'third')];
const note = selectedPersonalEvidence();
const annotated = selectedPersonalEvidence();
annotated.spans.push({ field: 'highlightedText', start: 0, end: 21, text: 'The original passage.', score: .8 });

describe('Library evidence and answer scope', () => {
    it.each([
        ['What do my notes reveal?', 'noteBody'],
        ['What did I jot down?', 'noteBody'],
        ['What did I highlight?', 'highlightedText'],
        ['Find my notes about sleep.\nWhat did I highlight about that idea?', 'highlightedText'],
    ])('keeps only the requested field for %s', (q, field) => {
        const eligible = libraryCandidates(q, [annotated], sources, []);
        expect(eligible.sources).toEqual([]);
        expect(eligible.personal[0].spans.map(span => span.field)).toEqual([field]);
        expect(annotated.spans).toHaveLength(2);
    });
    it('does not substitute highlights or notes for reflections', () => {
        expect(libraryCandidates('Based on my reflections, what could I try?', [annotated], sources, []))
            .toEqual({ personal: [], sources: [] });
    });
    it('keeps a personal and an editorial side when both are requested', () => {
        const result = libraryCandidates('Compare my note with the original passage.', [annotated], sources, []);
        expect(result.sources).toEqual(sources);
        expect(result.personal[0].spans).toEqual(note.spans);
    });
    it('resolves whole saved names and titles while retaining an unrecognized second work', () => {
        const rows = [{ content_id: 'one', content_item: { title: 'Winter Book', author: 'Amal Brown' },
            is_bookmarked: true, progress: null, last_interacted_at: null }];
        expect(namedLibraryItems('Who is Amal Browning?', rows)).toEqual([]);
        expect(namedLibraryItems('Who is AMAL BROWN?', rows)).toEqual(['one']);
        const question = 'Compare Winter Book with Vega on ice.';
        const eligible = libraryCandidates(question, [annotated], sources, namedLibraryItems(question, rows));
        expect(eligible.sources).toEqual(sources);
        expect(eligible.personal).toEqual([]);
    });
    it('keeps only the best match per title for simple location questions', () => {
        const ids = sources.map(s => s.evidenceId);
        expect(interleaveWorks(ids, sources, 'Where did I read about growth?')).toEqual([ids[0], ids[2]]);
        expect(interleaveWorks(ids, sources, 'Where did I read about growth and risk?')).toEqual([ids[0], ids[2], ids[1]]);
    });
    it('focuses one suggested priority without truncating a broader review', () => {
        const ids = ['a', 'b', 'c', 'd'];
        expect(interleaveWorks(ids, [], 'From my reflections, what should I focus on next?')).toEqual(['a', 'b']);
        expect(interleaveWorks(ids, [], 'What should I focus on next and why?')).toEqual(ids);
        expect(interleaveWorks(ids, [], 'What patterns occur across my notes?')).toEqual(ids);
    });
    it('uses an intact short record only for a single-record lookup', () => {
        const ids = [note.evidence.evidenceId];
        const lookup = 'What change does that note suggest?';
        expect(shortRecordReply(lookup, [note], ids)).toContain(note.spans[0].text);
        expect(shortRecordReply(lookup, [annotated], ids)).toBeUndefined();
        expect(shortRecordReply(lookup, [note], [...ids, 'other'])).toBeUndefined();
        expect(shortRecordReply('What should I do next?', [note], ids)).toBeUndefined();
        const clipped = { ...note, spans: [{ ...note.spans[0], start: 1 }] };
        expect(shortRecordReply(lookup, [clipped], ids)).toBeUndefined();
    });
    it('recognizes a reference to an approach without importing assistant text', () => {
        const result = contextualizeUserQuestion([{ role: 'user', content: 'How do I prevent distractions?' },
            { role: 'assistant', content: 'unverified' }, { role: 'user', content: 'Why is that approach easier?' }]);
        expect(result.embeddingQuestion).toContain('distractions');
        expect(result.semanticQuestion).not.toContain('unverified');
    });
    it('distinguishes a claim about an author from a request for a book', () => {
        expect(detectAskIntent('Which author suggests journaling?')).toBe('content_synthesis');
        expect(detectAskIntent('What book should I read next?')).toBe('reading_advisor');
    });
});

it('keeps a bare continuation anchored to its user topic only', () => {
    expect(continuationTopic('Go on.', 'Explain margin of safety.\nGo on.')).toBe('Explain margin of safety.');
    expect(continuationTopic('Why?', 'Explain margin of safety.\nWhy?')).toBeUndefined();
    expect(continuationTopic('Go on.', 'Go on.')).toBeUndefined();
    expect(continuationTopic('Go on.', 'A\nB\nGo on.')).toBeUndefined();
});

import { qualifySharedAnswer } from '@/lib/server/library-answer';
it('keeps the explanation without asserting an unknown comparison', () => {
    const question = 'Did the kayak and canoe both sink?';
    const partial = 'The kayak sank. The fate of the canoe is unknown.';
    expect(qualifySharedAnswer(question, 'No. ' + partial)).toBe(partial);
    expect(qualifySharedAnswer(question, 'No. The canoe floated.')).toBe('No. The canoe floated.');
    expect(qualifySharedAnswer('Did the kayak sink?', 'Yes. ' + partial)).toBe('Yes. ' + partial);
});
