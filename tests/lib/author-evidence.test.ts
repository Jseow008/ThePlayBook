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

    it('gives generation only the supported part and records what is missing', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Why was the compass put on the shelf, and what caused the ledger to be moved?';
        expect(await checkAuthorEvidence({ ...args, question })).toEqual({
            answerQuestion: 'what caused the ledger to be moved?',
            limitations: ['The source doesn’t establish an answer to “Why was the compass put on the shelf?”'],
        });
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            'Why was the compass put on the shelf?', 'what caused the ledger to be moved?',
        ]);
    });

    it('can check a work’s advice independently of a missing personal event', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: question.includes('does this work offer') ? ['source_segment:book'] : [] }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake',
            question: 'What award did you receive, and what caution do you give about success?',
        })).toEqual({ answerQuestion: 'what caution does this work offer about success?',
            limitations: ['The source doesn’t establish an answer to “What award did you receive?”'] });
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
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual(expect.arrayContaining([
            question, 'What explanation does the source give for Kai using written feedback?',
        ]));
    });

    it('checks the general preference separately from an unstated situation', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: /when making/i.test(question) ? [] : ['source_segment:book'] }));
        const question = 'Why do you prefer meeting in person when making a difficult decision?';
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toEqual({
            answerQuestion: 'Why do you prefer meeting in person?',
            limitations: ['The source doesn’t connect that preference specifically to making a difficult decision.'],
        });
        expect(selector.mock.calls.map(([input]) => input.question.split('\n\n').at(-1))).toEqual([
            'Why do you prefer meeting in person?', question,
        ]);
    });

    it('keeps a preference question about a specific event intact', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'Why do you prefer meeting in person when discussing your first workshop in 2022?';
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toBe(AUTHOR_UNSUPPORTED_CAUSE);
        expect(selector).toHaveBeenCalledOnce();
        expect(selector.mock.lastCall?.[0].question.endsWith(question)).toBe(true);
    });

    it('returns catalog names only for explicitly attributed source remarks selected as direct evidence', async () => {
        selector.mockImplementation(async ({ candidates }) => ({ ids: candidates.filter(candidate =>
            candidate.id.endsWith(':book') || candidate.fields[0].text.startsWith('Amina Lake said')).map(candidate => candidate.id) }));
        expect(await checkAuthorEvidence({ ...args, contributors: ['Nora Quill', 'Kai Wells', 'Amina Lake'],
            contextText: '## Workshop\nNora Quill hosted the panel. Kai Wells said private feedback was helpful. Amina Lake said discussions let people build on suggestions.',
            question: 'What helps participants build on suggestions?',
        })).toEqual({ speakers: ['Amina Lake'] });
        const remarks = selector.mock.calls.find(([input]) => input.candidates[0].id.includes(':remark:'))?.[0].candidates;
        expect(remarks?.flatMap(candidate => candidate.fields.map(field => field.text))).toEqual([
            'Kai Wells said private feedback was helpful.', 'Amina Lake said discussions let people build on suggestions.',
        ]);
    });

    it('does not use speaker matching to admit an unsupported question', async () => {
        selector.mockImplementation(async ({ candidates }) => ({ ids: candidates.filter(candidate => candidate.id.includes(':remark:')).map(candidate => candidate.id) }));
        expect(await checkAuthorEvidence({ ...args, contributors: ['Kai Wells', 'Amina Lake'],
            contextText: 'Kai Wells said private feedback was helpful.', question: 'Did Kai end the workshop early?',
        })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
    });

    it('leaves quoted text intact for the evidence check', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'Where did the source say "wait, and what happens next?"';
        await checkAuthorEvidence({ ...args, question });
        expect(selector.mock.lastCall?.[0].question).toEqual(question);
    });
});
