import { withAskNotesTiming } from "@/lib/server/ask-notes-timing";
import { structuralSelectionOutput } from "@/tests/fixtures/retrieval/selection-output";
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSelectedPersonalEvidence, recheckPersonalEvidenceCandidates } from '@/lib/server/personal-evidence-candidates';
import { retrievePersonalEvidence, PersonalEvidenceIndexNotReady } from '@/lib/server/personal-retrieval';
import type { PersonalEvidenceCandidate } from '@/lib/personal-evidence';
import { createGooglePersonalEvidenceEmbedder } from '@/lib/server/personal-evidence-ranking';
vi.mock('@/lib/server/personal-evidence-ranking', async (importOriginal) => ({
    ...await importOriginal<typeof import('@/lib/server/personal-evidence-ranking')>(),
    createGooglePersonalEvidenceEmbedder: vi.fn(),
}));
vi.mock('@/lib/server/personal-evidence-candidates', () => ({ loadSelectedPersonalEvidence: vi.fn(), recheckPersonalEvidenceCandidates: vi.fn() }));
const scope = { version: 1, itemType: 'all' } as const;
const id = '11111111-1111-4111-8111-111111111111';
const revision = '22222222-2222-4222-8222-222222222222';
const otherRevision = '33333333-3333-4333-8333-333333333333';
const getUser = vi.fn();
const rpc = vi.fn();
const abortSignal = vi.fn();
const supabase = { auth: { getUser }, rpc } as unknown as Parameters<typeof retrievePersonalEvidence>[0]['supabase'];
const ready = (matches: unknown[] = []) => ({ status: 'ready', total_records: matches.length ? 1 : 0, ready_records: matches.length ? 1 : 0, pending_records: 0, failed_records: 0, matches });
const match = (field = 'reflectionText') => ({ evidence_type: 'reflection', evidence_id: id, revision, field, chunk_index: 0, start_offset: 0, end_offset: 14, similarity: .9 });
const reflection = { type: 'reflection', evidenceId: `reflection:${id}`, id, userId: 'owner', prompt: 'My prompt', reflectionText: 'Stored answer.', fingerprint: 'current', source: null, sourceStatus: 'unavailable' } as PersonalEvidenceCandidate;
const selectionGenerator = vi.fn(async () => ({ output: structuralSelectionOutput([`reflection:${id}`]) }));
const request = (question: string) => ({ selectionGenerator, supabase, userId: 'owner', scope, question, signal: new AbortController().signal, queryEmbedding: Array.from({ length: 768 }, (_, index) => index === 0 ? 1 : 0) });

beforeEach(() => {
    vi.clearAllMocks();
    selectionGenerator.mockImplementation(async () => ({ output: structuralSelectionOutput([`reflection:${id}`]) }));
    vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([]);
    vi.mocked(recheckPersonalEvidenceCandidates).mockResolvedValue([]);
    rpc.mockReturnValue({ abortSignal });
    abortSignal.mockResolvedValue({ data: ready(), error: null });
    getUser.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
});

describe('indexed personal retrieval orchestration', () => {
    it('embeds only search text while preserving the complete selector question and admission threshold', async () => {
        const embed = vi.fn(async () => [request('unused').queryEmbedding]);
        vi.mocked(createGooglePersonalEvidenceEmbedder).mockReturnValue(embed);
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const semanticQuestion = 'Earlier user requests are not evidence. Current request: quote the reflection.';
        const embeddingQuestion = 'Find my reflection about ocean tides.\nQuote the reflection.';
        await retrievePersonalEvidence({ ...request('Quote the reflection.'), queryEmbedding: undefined, semanticQuestion, embeddingQuestion,
            selectionGenerator: async (selectionRequest) => {
                expect(JSON.parse(selectionRequest.prompt).question).toBe(semanticQuestion);
                return { output: structuralSelectionOutput([`reflection:${id}`]) };
            } });
        expect(embed).toHaveBeenCalledWith([embeddingQuestion], expect.objectContaining({ signal: expect.any(AbortSignal) }));
        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({ p_min_similarity: .55, p_scope: scope }));
    });
    it('measures actual retrieval and authorization phases without changing results', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const response = await withAskNotesTiming(async () => {
            const result = await retrievePersonalEvidence(request('What patterns appear?'));
            return Response.json({ text: result.contextText });
        });
        const timing = response.headers.get('server-timing');
        for (const phase of ['search', 'load_evidence', 'selection', 'revalidate_evidence', 'revalidate_search', 'revalidate_auth']) {
            expect(timing).toContain(`${phase};dur=`);
        }
        expect((await response.json()).text).toContain('Stored answer.');
        expect(rpc).toHaveBeenCalledTimes(2);
        expect(getUser).toHaveBeenCalledTimes(1);
        expect(timing).not.toContain('Stored answer');
    });

    it('queries the complete index scope and materializes only server-ranked records', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const result = await retrievePersonalEvidence(request('What patterns appear?'));
        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({ p_scope: scope, p_match_count: 32 }));
        expect(loadSelectedPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({ selected: [{ type: 'reflection', id }] }));
        expect(result.contextText).toContain('Stored answer.');
        expect(result.stats.embeddedInputs).toBe(0);
        expect(recheckPersonalEvidenceCandidates).toHaveBeenCalledWith(expect.objectContaining({ candidates: [reflection] }));
        expect(rpc).toHaveBeenCalledTimes(2);
    });
    it('prioritizes a current signed reference when the vector search misses it', async () => {
        abortSignal.mockResolvedValue({ data: { ...ready(), total_records: 1, ready_records: 1 }, error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([]);
        const result = await retrievePersonalEvidence({
            ...request('Did that reading establish an effect?'),
            preferredEvidence: {
                evidence: reflection, exactQuote: null, score: 1,
                spans: [{ field: 'reflectionText', start: 0, end: 14, text: 'Stored answer.', score: 1 }],
            },
        });
        expect(result.items.map(item => item.evidence.evidenceId)).toEqual([reflection.evidenceId]);
        expect(result.contextText).toContain('Stored answer.');
        expect(recheckPersonalEvidenceCandidates).toHaveBeenCalledWith(expect.objectContaining({ candidates: [reflection] }));
        expect(rpc).toHaveBeenCalledTimes(2);
    });
    it.each(['pending', 'failed'] as const)('refuses %s indexing instead of returning incomplete or false-empty results', async (status) => {
        abortSignal.mockResolvedValue({ data: { ...ready(), status, total_records: 1, [status === 'pending' ? 'pending_records' : 'failed_records']: 1 }, error: null });
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toBeInstanceOf(PersonalEvidenceIndexNotReady);
        expect(loadSelectedPersonalEvidence).not.toHaveBeenCalled();
    });
    it('rejects edits while materializing a selected indexed record', async () => {
        abortSignal.mockResolvedValueOnce({ data: ready([match()]), error: null }).mockResolvedValueOnce({ data: ready([{ ...match(), revision: otherRevision }]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('Personal index changed');
    });
    it('rejects live deletion and revoked or replaced authentication', async () => {
        vi.mocked(recheckPersonalEvidenceCandidates).mockRejectedValueOnce(new Error('deleted during ranking'));
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('deleted during ranking');
        for (const user of [null, { id: 'other-account' }]) {
            getUser.mockResolvedValue({ data: { user }, error: null });
            await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('RETRIEVAL_AUTH_CHANGED');
        }
    });
    it('quotes the complete stored reflection field directly under a reflection scope', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const result = await retrievePersonalEvidence({ ...request('Quote exactly the stored passage.'), scope: { version: 1, itemType: 'reflection' } });
        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({ p_field: 'reflectionText', p_match_count: 32 }));
        expect(result.items[0].exactQuote).toBe('Stored answer.');
    });
    it.each([true, false])('routes plural notes to the attached note in all scope (implicit personal quotation: %s)', async (implicitHighlightQuote) => {
        const highlightedText = 'The copied source recommends silence.';
        const noteBody = 'My own note: discussion helped me understand.';
        const highlight = { type: 'highlight', evidenceId: `highlight:${id}`, id, userId: 'owner',
            highlightedText, noteBody, fingerprint: 'current', source: null, sourceStatus: 'unavailable',
        } as PersonalEvidenceCandidate;
        abortSignal.mockResolvedValue({ data: ready([
            { ...match('highlightedText'), evidence_type: 'highlight', end_offset: highlightedText.length },
            { ...match('noteBody'), evidence_type: 'highlight', end_offset: noteBody.length },
        ]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([highlight]);
        const generate: Parameters<typeof retrievePersonalEvidence>[0]['selectionGenerator'] = async selection => {
            expect(JSON.parse(selection.prompt).candidates[0].fields).toEqual([
                { name: 'highlightedText', text: highlightedText },
                { name: 'noteBody', text: noteBody },
            ]);
            return { output: structuralSelectionOutput([`highlight:${id}`]) };
        };

        const result = await retrievePersonalEvidence({ ...request('Quote my notes about understanding exactly.'), implicitHighlightQuote, selectionGenerator: generate });

        expect(rpc).toHaveBeenCalledTimes(2);
        for (const [, args] of rpc.mock.calls) expect(args).toMatchObject({ p_scope: scope, p_field: 'noteBody' });
        expect(result.quoteField).toBe('noteBody');
        expect(result.items[0].exactQuote).toBe(noteBody);
        expect(result.items[0].spans).toEqual([expect.objectContaining({ field: 'noteBody', text: noteBody })]);
        expect(result.contextText).not.toContain(highlightedText);
    });
    it.each([
        { question: "Show my note attached to the kettle highlight verbatim.", searchField: 'highlightedText' },
        { question: "Quote my exact note about the green triangle.", searchField: 'noteBody' },
    ])('locates the note through $searchField and returns the exact saved note', async ({ question, searchField }) => {
        const highlightedText = 'The passage mentions a kettle.';
        const noteBody = 'Drawing a green triangle helps me pause.';
        const highlight = { type: 'highlight', evidenceId: `highlight:${id}`, id, userId: 'owner',
            highlightedText, noteBody, fingerprint: 'current', source: null, sourceStatus: 'unavailable',
        } as PersonalEvidenceCandidate;
        abortSignal.mockResolvedValue({ data: ready([
            { ...match('highlightedText'), evidence_type: 'highlight', end_offset: highlightedText.length },
            { ...match('noteBody'), evidence_type: 'highlight', end_offset: noteBody.length },
        ]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([highlight]);

        const result = await retrievePersonalEvidence(request(question));

        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({
            p_scope: { version: 1, itemType: 'note' }, p_field: searchField,
        }));
        expect(selectionGenerator).not.toHaveBeenCalled();
        expect(result.items[0].exactQuote).toBe(noteBody);
    });
    it.each([true, false])('routes plural reflections to the stored answer in all scope (implicit personal quotation: %s)', async (implicitHighlightQuote) => {
        abortSignal.mockResolvedValue({ data: ready([match(), { ...match('prompt'), end_offset: 'My prompt'.length }]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);

        const result = await retrievePersonalEvidence({ ...request('Quote my reflections about attention exactly.'), implicitHighlightQuote });

        expect(rpc).toHaveBeenCalledTimes(2);
        for (const [, args] of rpc.mock.calls) expect(args).toMatchObject({ p_scope: scope, p_field: 'reflectionText' });
        expect(result.quoteField).toBe('reflectionText');
        expect(result.items[0].exactQuote).toBe('Stored answer.');
        expect(result.items[0].spans).toEqual([expect.objectContaining({ field: 'reflectionText', text: 'Stored answer.' })]);
        expect(result.contextText).not.toContain('My prompt');
    });
    it('does not interpret an editorial quotation as a personal highlight request', async () => {
        await retrievePersonalEvidence({ ...request('Quote the source passage'), implicitHighlightQuote: false });
        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({ p_field: undefined }));
    });
    it('uses contextual semantics for selection while prior quote wording cannot enable quote mode', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const semanticQuestion = 'Earlier user request: Quote my reflection about attention exactly. Current request: Summarize that idea.';
        const result = await retrievePersonalEvidence({ ...request('Summarize that idea.'), semanticQuestion,
            selectionGenerator: async (selectionRequest) => {
                expect(JSON.parse(selectionRequest.prompt)).toMatchObject({ question: semanticQuestion, exactQuote: false });
                return { output: structuralSelectionOutput([`reflection:${id}`]) };
            },
        });
        expect(result.quoteField).toBeUndefined();
        expect(result.items[0].exactQuote).toBeNull();
        expect(rpc).toHaveBeenCalledWith('match_personal_evidence', expect.objectContaining({ p_field: undefined }));
    });
    it('propagates cancellation and does not deliver after final authentication', async () => {
        const controller = new AbortController();
        getUser.mockImplementation(async () => { controller.abort(); return { data: { user: { id: 'owner' } }, error: null }; });
        await expect(retrievePersonalEvidence({ ...request('Question'), signal: controller.signal })).rejects.toThrow();
        expect(abortSignal.mock.lastCall?.[0].aborted).toBe(true);
    });
    it('rejects malformed vectors and out-of-range indexed spans', async () => {
        await expect(retrievePersonalEvidence({ ...request('Question'), queryEmbedding: [1] })).rejects.toThrow('Invalid personal retrieval query embedding');
        abortSignal.mockResolvedValue({ data: ready([{ ...match(), end_offset: 100 }]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('Invalid indexed evidence span');
    });
    it('does not send a stronger but semantically rejected capture to the answer model', async () => {
        const irrelevantId = '44444444-4444-4444-8444-444444444444';
        const irrelevant = { ...reflection, id: irrelevantId, evidenceId: `reflection:${irrelevantId}`, reflectionText: 'Unrelated text' } as PersonalEvidenceCandidate;
        abortSignal.mockResolvedValue({ data: ready([match(), { ...match(), evidence_id: irrelevantId, similarity: .99 }]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([irrelevant, reflection]);
        const result = await retrievePersonalEvidence(request('What patterns appear?'));
        expect(result.items.map(item => item.evidence.id)).toEqual([id]);
        expect(result.contextText).not.toContain('Unrelated text');
        expect(selectionGenerator).toHaveBeenCalledTimes(1);
    });
    it('keeps bounded candidates unformatted until the joint Library selection', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        const result = await retrievePersonalEvidence({ ...request('What patterns appear?'), deferSelection: true });
        expect(result.items).toHaveLength(1);
        expect(result.contextText).toBe('');
        expect(result.selection).toBeNull();
        expect(selectionGenerator).not.toHaveBeenCalled();
    });
    it('fails closed when the selector invents an unauthorized ID or fails', async () => {
        abortSignal.mockResolvedValue({ data: ready([match()]), error: null });
        vi.mocked(loadSelectedPersonalEvidence).mockResolvedValue([reflection]);
        selectionGenerator.mockResolvedValueOnce({ output: structuralSelectionOutput(['reflection:another-account']) });
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('INVALID_SELECTION');
        selectionGenerator.mockRejectedValueOnce(new Error('provider failed'));
        await expect(retrievePersonalEvidence(request('Question'))).rejects.toThrow('UNAVAILABLE');
    });

});
