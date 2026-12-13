import { selectedPersonalEvidence } from "../helpers/selected-personal-evidence";
import { structuralSelectionOutput } from "@/tests/fixtures/retrieval/selection-output";
import { describe, expect, it, vi } from 'vitest';
import { composeLibraryEvidence, selectLibraryEvidence, loadLibrarySourceEvidence, type LibrarySourceEvidence } from '@/lib/server/library-evidence';
import type { rankPersonalEvidence } from '@/lib/server/personal-evidence-ranking';

const personal = (items: Awaited<ReturnType<typeof rankPersonalEvidence>>['items'] = []) => ({ items }) as Awaited<ReturnType<typeof rankPersonalEvidence>>;
const source = (id: string, text: string, score = .9): LibrarySourceEvidence => ({
    type: 'source_segment', evidenceId: `source_segment:${id}`, id, contentItemId: 'content',
    title: 'Current editorial source', text, fingerprint: 'revision', score,
    span: { text, start: 0, end: text.length },
});

describe('library evidence delivery budget', () => {
    it('labels note-only input by the supplied field even though it belongs to a highlight row', () => {
        const result = composeLibraryEvidence(personal([selectedPersonalEvidence()]), []);
        expect(result.contextText).toContain('[Personal note:');
        expect(result.contextText).not.toContain('[Personal highlight:');
    });
    it('keeps a selected late semantic span, never replacing it with the passage prefix', () => {
        const item = source('a', 'Irrelevant beginning. '.repeat(100));
        item.span = { text: 'The relevant ending.', start: item.text.length, end: item.text.length + 20 };
        const result = composeLibraryEvidence(personal(), [item]);
        expect(result.contextText).toContain('The relevant ending.');
        expect(result.contextText).not.toContain('Irrelevant beginning.');
        expect(result.evidenceIds).toEqual(['source_segment:a']);
    });
    it('omits whole oversized blocks and reports only evidence actually supplied', () => {
        const result = composeLibraryEvidence(personal(), [source('large', '🚀'.repeat(2000)), source('fits', 'A complete smaller passage.', .8)]);
        expect(result.evidenceIds).toEqual(['source_segment:fits']);
        expect(result.contextText).not.toContain('🚀');
        expect(Buffer.byteLength(result.contextText)).toBeLessThanOrEqual(4000);
    });
    it('keeps the attached disagreement with the selected highlight', () => {
        const item = {
            evidence: { type: 'highlight', evidenceId: 'highlight:a', source: { title: 'Source' }, sourceStatus: 'available' }, score: .9,
            spans: [{ field: 'highlightedText', start: 0, end: 18, text: 'Always work alone.' }, { field: 'noteBody', start: 0, end: 37, text: 'I disagree: collaboration works better.' }],
        } as Awaited<ReturnType<typeof rankPersonalEvidence>>['items'][number];
        const result = composeLibraryEvidence(personal([item]), []);
        expect(result.contextText).toContain('highlightedText');
        expect(result.contextText).toContain('noteBody');
        expect(result.contextText).toContain('I disagree: collaboration works better.');
    });
    it('shares the eight-item limit across evidence types', () => {
        const result = composeLibraryEvidence(personal(), Array.from({ length: 12 }, (_, i) => source(String(i), 'Small passage.')));
        expect(result.evidenceIds).toHaveLength(8);
    });
});

describe('live editorial source materialization', () => {
    function client(rows: unknown[], error: unknown = null) {
        const query = { select: vi.fn(), in: vi.fn(), is: vi.fn(), abortSignal: vi.fn() };
        query.select.mockReturnValue(query); query.in.mockReturnValue(query); query.is.mockReturnValue(query);
        query.abortSignal.mockResolvedValue({ data: rows, error });
        const rpc = vi.fn(() => ({ abortSignal: vi.fn().mockResolvedValue({ data: [{ segment_id: 'segment', content_item_id: 'content', similarity: .9 }], error: null }) }));
        return { supabase: { rpc, from: vi.fn(() => query) } as unknown as Parameters<typeof loadLibrarySourceEvidence>[0]['supabase'], query };
    }
    it('requires the live source association and currently published parent', async () => {
        const valid = { id: 'segment', item_id: 'content', markdown_body: 'Current full passage', content_item: { id: 'content', title: 'Source', status: 'verified', deleted_at: null } };
        for (const row of [valid, { ...valid, item_id: 'wrong' }, { ...valid, content_item: { ...valid.content_item, status: 'draft' } }, { ...valid, content_item: null }]) {
            const testClient = client([row]);
            const result = await loadLibrarySourceEvidence({ ...testClient, userId: 'user', queryEmbedding: [1], signal: new AbortController().signal });
            expect(result).toHaveLength(row === valid ? 1 : 0);
            expect(testClient.query.is).toHaveBeenCalledWith('deleted_at', null);
        }
    });
    it('fails explicitly instead of turning a database failure into no results', async () => {
        await expect(loadLibrarySourceEvidence({ ...client([], { message: 'offline' }), userId: 'user', queryEmbedding: [1], signal: new AbortController().signal })).rejects.toThrow('Source retrieval failed');
    });
});


describe('joint semantic evidence selection', () => {
    const emptyPersonal = () => ({ ...personal(), candidateCount: 0, quoteField: undefined, selection: null }) as Parameters<typeof selectLibraryEvidence>[0]['personal'];
    it('selects a lower-vector-ranked relevant source and expands its exact stored text', async () => {
        const correct = source('correct', 'Complete stored source, including its ending.', .6);
        correct.span = { text: 'Complete stored source', start: 0, end: 22 };
        const generate = vi.fn(async () => ({ output: structuralSelectionOutput(['source_segment:correct']) }));
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [source('glossary', 'A shared word definition.', .99), correct],
            question: 'Quote the passage about the stored source exactly.', signal: new AbortController().signal, selectionGenerator: generate });
        expect(result.exactQuote).toBe(correct.text);
        expect(result.sources.map(item => item.id)).toEqual(['correct']);
        expect(generate).toHaveBeenCalledTimes(1);
    });
    it('retains exact-quote identity even when extract composition drops its oversized metadata', async () => {
        const record = source('near-budget', 'a'.repeat(3950));
        record.title = 'Long title '.repeat(30);
        record.span = { text: record.text, start: 0, end: record.text.length };
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [record],
            question: 'Quote the source exactly.', signal: new AbortController().signal,
            selectionGenerator: async () => ({ output: structuralSelectionOutput([record.evidenceId]) }) });
        expect(result.exactQuote).toBe(record.text);
        expect(result.evidenceIds).toEqual([]);
        expect(result.quotedEvidenceId).toBe(record.evidenceId);
    });
    it('keeps provider selection order instead of resorting by vector similarity', async () => {
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [source('high', 'Related detail.', .99), source('low', 'Core answer.', .6)],
            question: 'Explain the answer.', signal: new AbortController().signal,
            selectionGenerator: async () => ({ output: structuralSelectionOutput(['source_segment:low', 'source_segment:high']) }) });
        expect(result.evidenceIds).toEqual(['source_segment:low', 'source_segment:high']);
    });
    it('does not reintroduce a duplicate work when rendering a location answer', async () => {
        const result = await selectLibraryEvidence({ personal: emptyPersonal(),
            sources: [source('a', 'Best passage.'), source('b', 'Another passage.')],
            question: 'Where did I read about growth?', signal: new AbortController().signal,
            selectionGenerator: async () => ({ output: structuralSelectionOutput(['source_segment:a', 'source_segment:b']) }) });
        expect(result.evidenceIds).toEqual(['source_segment:a']);
        expect(result.contextText).not.toContain('Another passage.');
    });
    it('does not replace a semantic abstention with vector matches', async () => {
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [source('unrelated', 'A generic passage.')],
            question: 'What is my private booking reference?', signal: new AbortController().signal,
            selectionGenerator: async () => ({ output: structuralSelectionOutput([]) }) });
        expect(result.evidenceIds).toEqual([]);
        expect(result.exactQuote).toBeNull();
        expect(result.contextText).toBe('');
    });
    it('checks both subjects and the shared predicate in a single selection', async () => {
        const left = source('left', 'The garden tags lost their ink in the rain.');
        const right = source('right', 'The meal chalkboard stayed readable during the power cut.');
        const question = 'Did the garden tags and meal chalkboard both lose their ink in the rain?';
        const selectionGenerator = vi.fn(async (request: { prompt: string }) => {
            const input = JSON.parse(request.prompt);
            expect(input.question).toContain('about the garden tags?');
            expect(input.question).toContain('about meal chalkboard?');
            expect(input.question).toContain(question);
            return { output: structuralSelectionOutput([left.evidenceId, right.evidenceId]) };
        });
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [left, right], question,
            signal: new AbortController().signal, selectionGenerator });
        expect(selectionGenerator).toHaveBeenCalledTimes(1);
        expect(result.evidenceIds).toEqual([left.evidenceId, right.evidenceId]);
    });
    it('does not turn a follow-up summary into an editorial quotation because history mentioned quote', async () => {
        const semanticQuestion = 'Earlier user request: Quote the source passage about attention. Current request: Summarize that idea.';
        const result = await selectLibraryEvidence({ personal: emptyPersonal(), sources: [source('current', 'Current relevant passage.')],
            question: 'Summarize that idea.', semanticQuestion, signal: new AbortController().signal,
            selectionGenerator: async (request) => {
                expect(JSON.parse(request.prompt)).toMatchObject({ question: semanticQuestion, exactQuote: false });
                return { output: structuralSelectionOutput(['source_segment:current']) };
            },
        });
        expect(result.exactQuote).toBeNull();
        expect(result.evidenceIds).toEqual(['source_segment:current']);
    });
});

describe('Library answer scope', () => {
    const request = { signal: new AbortController().signal };
    it('keeps credited titles in both stages and reserves context for the second author', async () => {
        const a = { ...source('a', 'A'.repeat(1550)), author: 'Ada North', contentItemId: 'one' };
        const extra = { ...source('extra', 'B'.repeat(1550)), author: 'Ada North', contentItemId: 'one' };
        const b = { ...source('b', 'C'.repeat(1550)), author: 'Bo South', contentItemId: 'two' };
        const result = await selectLibraryEvidence({ ...request, question: 'What do Ada North and Bo South agree on?',
            personal: personal() as Parameters<typeof selectLibraryEvidence>[0]['personal'],
            namedItems: ['one', 'two'], sources: [a, extra, b],
            selectionGenerator: async ({ prompt }) => {
                const input = JSON.parse(prompt);
                expect(input.question).toContain('about Ada North?');
                expect(input.question).toContain('about Bo South?');
                expect(input.candidates[2].title).toContain('Bo South');
                return { output: structuralSelectionOutput([a.evidenceId, extra.evidenceId, b.evidenceId]) };
            } });
        expect(result.evidenceIds).toEqual([a.evidenceId, b.evidenceId]);
        expect(result.contextText).toContain('Ada North');
        expect(result.contextText).toContain('Bo South');
    });
});

it.each([true, false])('only includes independently verified evidence for an omitted subject (%s)', async supported => {
    const left = source('left', 'The kayak sank.');
    const right = source('right', 'The canoe was blue.');
    const result = await selectLibraryEvidence({
        personal: personal() as Parameters<typeof selectLibraryEvidence>[0]['personal'],
        sources: [left, right], question: 'Did the kayak and canoe both sink?',
        signal: new AbortController().signal,
        selectionGenerator: async ({ prompt }) => {
            const input = JSON.parse(prompt);
            if (input.candidates.length === 2) return { output: structuralSelectionOutput([left.evidenceId]) };
            expect(input.question).toBe('What does the saved evidence say about canoe?');
            expect(input.candidates.map((item: { id: string }) => item.id)).toEqual([right.evidenceId]);
            return { output: structuralSelectionOutput(supported ? [right.evidenceId] : []) };
        },
    });
    expect(result.evidenceIds).toEqual(supported ? [left.evidenceId, right.evidenceId] : [left.evidenceId]);
});

it('checks an omitted condition only in other passages of the selected works', async () => {
    const question = 'Were the kayak and canoe both rented for a weekend?';
    const main = source('main', 'The kayak and canoe were rented.');
    const detail = source('detail', 'The canoe rental lasted one weekend.');
    const unrelated = { ...source('elsewhere', 'A weekend trip.'), contentItemId: 'elsewhere' };
    const result = await selectLibraryEvidence({
        personal: personal() as Parameters<typeof selectLibraryEvidence>[0]['personal'],
        sources: [main, detail, unrelated], question, signal: new AbortController().signal,
        selectionGenerator: async ({ prompt }) => {
            const input = JSON.parse(prompt);
            if (input.candidates.length === 3) return { output: structuralSelectionOutput([main.evidenceId]) };
            expect(input.question).toContain("about canoe?");
            expect(input.question).not.toContain("both");
            expect(input.candidates.map((item: { id: string }) => item.id)).toEqual([detail.evidenceId]);
            return { output: structuralSelectionOutput([detail.evidenceId]) };
        },
    });
    expect(result.evidenceIds).toEqual([main.evidenceId, detail.evidenceId]);
});

describe('Mixed Library evidence', () => {
    const entry = selectedPersonalEvidence();
    entry.spans.push({ field: 'highlightedText', text: 'The original passage.', start: 0, end: 21, score: .8 });
    const editorial = source('published', 'Editorial directions.');
    const options = {
        personal: personal([entry]) as Parameters<typeof selectLibraryEvidence>[0]['personal'],
        sources: [editorial], signal: new AbortController().signal,
        selectionGenerator: async ({ prompt }: { prompt: string }) => {
            const input = JSON.parse(prompt);
            expect(input.candidates[0].fields.map((f: { name: string }) => f.name)).toEqual(['noteBody', 'highlightedText']);
            return { output: structuralSelectionOutput([entry.evidence.evidenceId, editorial.evidenceId]) };
        },
    };
    it('retains personal experience explicitly requested alongside a source lookup', async () => {
        const result = await selectLibraryEvidence({ ...options, question: 'What source guidance can I use? Include my personal experience.' });
        expect(result.evidenceIds).toEqual([entry.evidence.evidenceId, editorial.evidenceId]);
    });
    it('delivers only the requested field alongside the editorial passage', async () => {
        const result = await selectLibraryEvidence({ ...options, question: 'Compare the editorial instructions with my note.' });
        expect(result.personal.items[0].spans.map(s => s.field)).toEqual(['noteBody']);
        expect(result.contextText).toContain('Editorial directions.');
        expect(result.contextText).not.toContain('The original passage.');
    });
});
