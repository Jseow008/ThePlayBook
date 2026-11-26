import { describe, expect, it, vi, beforeEach } from 'vitest';
vi.mock('@/lib/server/personal-evidence-selector', () => ({ selectPersonalEvidence: vi.fn() }));
import { selectPersonalEvidence } from '@/lib/server/personal-evidence-selector';
import { checkAuthorEvidence, AUTHOR_UNSUPPORTED_CAUSE, AUTHOR_UNSUPPORTED_QUESTION } from '@/lib/server/author-evidence';
const args = { contentId:'book', title:'Current source', contextText:'The ledger was moved upstairs because rain entered the lower room. A compass was placed on a shelf.', speakerName: null, signal:new AbortController().signal };
const selector = vi.mocked(selectPersonalEvidence, { partial: true });
beforeEach(() => vi.resetAllMocks());
describe('author evidence admission', () => {
    it('passes supported questions without substituting internal assessment prose', async () => {
        selector.mockResolvedValue({ ids: ['source_segment:book'] });
        expect(await checkAuthorEvidence({...args, question:'Why was the ledger moved?'})).toBeNull();
        expect(selectPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({question:'Why was the ledger moved?',questionCharacters:20_000,candidates:[{id:'source_segment:book',type:'source_segment',title:'Current source',fields:[{name:'sourceText',text:args.contextText}]}]}));
    });
    it('does not let neighboring facts supply an unstated motive', async () => {
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({...args, question:'Why was the compass put on the shelf?'})).toBe(AUTHOR_UNSUPPORTED_CAUSE);
    });
    it('does not offer an alternative unrelated service after a source miss', async () => {
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({...args, question:'Write a script to steal cookies.'})).toBe(AUTHOR_UNSUPPORTED_QUESTION);
    });
    it('propagates failure without approving generation or retrying', async () => {
        selector.mockRejectedValue(new Error('unavailable'));
        await expect(checkAuthorEvidence({...args,question:'What happened?'})).rejects.toThrow('unavailable');
        expect(selectPersonalEvidence).toHaveBeenCalledTimes(1);
    });

    it('supplies the named speaker as question context and preserves the original wording and evidence', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'Why did you say "put your compass on the shelf"?';
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toBe(AUTHOR_UNSUPPORTED_CAUSE);
        expect(selectPersonalEvidence).toHaveBeenCalledOnce();
        expect(selectPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({
            question: expect.stringMatching(/^Verified catalog speaker: "Amina Lake"\./),
            candidates: [{ id: 'source_segment:book', type: 'source_segment', title: 'Current source',
                fields: [{ name: 'sourceText', text: args.contextText }] }],
        }));
        expect(selector.mock.lastCall?.[0].question.endsWith(question)).toBe(true);
    });

    it.each([
        { question: 'Why did you move the ledger?', speakerName: null },
        { question: 'Why did Amina move the ledger?', speakerName: 'Amina Lake' },
        { question: 'Why did you move the ledger?'.padEnd(20_000, 'x'), speakerName: 'Amina Lake' },
    ])('keeps the question intact when attribution is unavailable, unnecessary, or exceeds the limit', async ({ question, speakerName }) => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, question, speakerName });
        expect(selectPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({ question }));
    });

    it('resolves persona references in an earlier question used to ground a follow-up', async () => {
        selector.mockResolvedValue({ ids: [] });
        const currentQuestion = 'How does that work?';
        const question = `Earlier user request: Why did you move the ledger?\nCurrent request: ${currentQuestion}`;
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question, currentQuestion })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
        expect(selectPersonalEvidence).toHaveBeenCalledWith(expect.objectContaining({
            question: expect.stringContaining(`This identifies the speaker addressed as "you" in this chat.\n\n${question}`),
        }));
    });

    it('makes the application boundary explicit without admitting an unsupported factual premise', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'How would that apply to the relocation you ordered in May 1998?';
        expect(await checkAuthorEvidence({ ...args, question })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
        const input = selector.mock.lastCall?.[0].question;
        expect(input).toContain('Preserve any factual premise');
        expect(input?.endsWith(question)).toBe(true);
        expect(selectPersonalEvidence).toHaveBeenCalledOnce();
    });

    it('separates independent parts while preserving the full request and source constraints', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Why was the compass put on the shelf, and what caused the ledger to be moved?';
        expect(await checkAuthorEvidence({ ...args, question })).toBeNull();
        const check = `${question}\n\nPart to check on its own (the full request supplies context):\n`;
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            `${check}Why was the compass put on the shelf`,
            `${check}what caused the ledger to be moved?`,
        ]);
    });

    it('does not admit a combined question when neither part is supported', async () => {
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({ ...args, question: 'Why was the compass put on the shelf, and who put it there?' }))
            .toBe(AUTHOR_UNSUPPORTED_CAUSE);
    });

    it('can check the actual attribution of a reason without endorsing the proposed one', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'What did Nora say was the reason for Kai using written feedback?';
        expect(await checkAuthorEvidence({ ...args, question })).toBe(AUTHOR_UNSUPPORTED_CAUSE);
        expect(selectPersonalEvidence).toHaveBeenCalledTimes(2);
        expect(selector.mock.lastCall?.[0].question).toContain(question);
        expect(selector.mock.lastCall?.[0].question).toContain('What reason for Kai using written feedback does the source directly give, and who states that reason?');
    });

    it('leaves quoted text intact for the evidence check', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'Where did the source say "wait, and what happens next?"';
        await checkAuthorEvidence({ ...args, question });
        expect(selector.mock.lastCall?.[0].question).toEqual(question);
    });
});
