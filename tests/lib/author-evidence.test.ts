import { describe, expect, it, vi, beforeEach } from 'vitest';
vi.mock('@/lib/server/personal-evidence-selector', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/server/personal-evidence-selector')>(), selectPersonalEvidence: vi.fn() }));
import { PersonalEvidenceSelectionError, selectPersonalEvidence } from '@/lib/server/personal-evidence-selector';
import { checkAuthorEvidence, AUTHOR_UNSUPPORTED_CAUSE, AUTHOR_UNSUPPORTED_QUESTION } from '@/lib/server/author-evidence';
import { CORE_ARGUMENT } from '@/lib/author-chat-suggestions';
const args = { contentId:'book', title:'Current source', contextText:'The ledger was moved upstairs because rain entered the lower room. A compass was placed on a shelf.', speakerName: null, signal:new AbortController().signal };
const selector = vi.mocked(selectPersonalEvidence, { partial: true });
beforeEach(() => vi.resetAllMocks());
describe('author evidence admission', () => {
    const overview = {
        ...args, wholeWork: true, question: CORE_ARGUMENT,
        contextText: '## A long heading is not a reason to choose this section\nCredits.\n\n---\n\n## Details\nMoving the ledger prevented further rain damage.',
    };
    it('isolates a real section by its body only after two empty overview selections', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: [] })
            .mockResolvedValueOnce({ ids: ['source_segment:book:1'] });
        expect(await checkAuthorEvidence(overview)).toBeNull();
        expect(selector).toHaveBeenCalledTimes(3);
        expect(selector.mock.calls[2][0]).toMatchObject({
            question: CORE_ARGUMENT,
            candidates: [{ id: 'source_segment:book:1', title: 'Details', type: 'source_segment',
                fields: [{ name: 'sourceText', text: '## Details\nMoving the ledger prevented further rain damage.' }] }],
        });
    });

    it('does not promote a heading alone or an empty result into support', async () => {
        selector.mockResolvedValue({ ids: [] });
        const contextText = '## Claim\n\n\n---\n\n## Another claim\n ';
        expect(await checkAuthorEvidence({ ...overview, contextText })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
        expect(selector).toHaveBeenCalledTimes(2);
    });

    it.each([
        { change: { wholeWork: false }, facets: 1 },
        { change: { question: "What year was the building sold?" }, facets: 1 },
        { change: { question: CORE_ARGUMENT + " Was it sold?" }, facets: 2 },
    ])('checks all $facets parts without using the overview fallback ($change)', async ({ change, facets }) => {
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({ ...overview, ...change })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
        expect(selector).toHaveBeenCalledTimes(facets);
        for (const [call] of selector.mock.calls) {
            expect(call.candidates).toMatchObject([{ title: args.title, fields: [{ text: overview.contextText }] }]);
        }
    });

    it('propagates an unavailable section check instead of treating an error as an empty selection', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockRejectedValueOnce(new Error('unavailable'));
        await expect(checkAuthorEvidence(overview)).rejects.toThrow('unavailable');
        expect(selector).toHaveBeenCalledTimes(2);
    });

    it('keeps the topic for an attached why question', async () => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, question: 'When should a group hold planning meetings, and why?' });
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            'When should a group hold planning meetings?',
            'Earlier clause for reference: When should a group hold planning meetings?\nCurrent question: why?',
        ]);
    });

    it('checks the named actor and the unsupported date as separate asks', async () => {
        selector.mockImplementation(async ({ question }) => ({
            ids: question === 'Why did Rina Bose move the cards?' ? ['source_segment:book'] : [],
        }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Rina Bose',
            question: 'Why did you move the cards, and what year did you make the change?' })).toMatchObject({
            answerQuestion: 'Why did you move the cards?',
            limitations: [expect.stringContaining('what year')],
        });
    });

    it('separates a documented method purpose from the date it was first used', async () => {
        selector.mockImplementation(async ({ question }) => ({
            ids: question === 'What purpose does the source give for Cole’s debrief as a method?' ? ['source_segment:book'] : [],
        }));
        expect(await checkAuthorEvidence({ ...args, question: 'When was Cole’s first debrief, and what is its stated purpose?' })).toMatchObject({
            answerQuestion: 'What purpose does the source give for Cole’s debrief as a method?',
            limitations: [expect.stringContaining('first debrief')],
        });
    });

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

    it('connects a documented method question to the verified speaker at the evidence check', async () => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question: 'How do you record faults when the system is offline?' });
        expect(selector.mock.lastCall?.[0].question).toBe('How does Amina Lake record faults when the system is offline?');
    });

    it('allows a recorded absence of cost to support one part of a mixed question', async () => {
        selector.mockResolvedValue({ ids: ['source_segment:book'] });
        await checkAuthorEvidence({ ...args, question: 'Who warned about the glare, and what cost did Amina report?' });
        expect(selector.mock.calls.map(([input]) => input.question)).toContain('Did Amina report a cost?');
    });

    it('can answer the documented method and disclose an unsupported condition', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: /if the network/i.test(question) ? [] : ['source_segment:book'] }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake',
            question: 'How do you record faults if the network has failed?' })).toEqual({
            answerQuestion: 'How do you record faults?',
            limitations: ['The source doesn’t establish how that works if the network has failed.'],
        });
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

    it('checks a hypothetical illustration against the resolved topic', async () => {
        selector.mockResolvedValue({ ids: ['source_segment:book'] });
        const currentQuestion = 'Could you show me how this might look after a promotion?';
        const question = `Earlier user requests:\n1. What does the work say about staying teachable?\nCurrent request:\n${currentQuestion}`;
        await checkAuthorEvidence({ ...args, question, currentQuestion });
        expect(selector.mock.lastCall?.[0].question).toContain('For an application to a hypothetical situation');
        expect(selector.mock.lastCall?.[0].question.endsWith(question)).toBe(true);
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
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            expect.stringContaining('Verified catalog speaker: "Amina Lake".'),
            'what caution does this work offer about success?',
        ]);
    });

    it('resolves an explicitly named subject in a dependent facet without carrying over another ask', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Which year did Sherman first write about confidence, and which qualities made his confidence credible?';
        const scope = 'which qualities made Sherman’s confidence credible?';
        expect(await checkAuthorEvidence({ ...args, question })).toMatchObject({ answerQuestion: scope });
        expect(selector.mock.calls[1][0].question).toEqual(scope);
    });

    it('does not pick between multiple people in the previous clause', async () => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, question: 'When did Sherman meet Lincoln, and which of his opinions changed?' });
        expect(selector.mock.calls[1][0].question).toContain('Current question: which of his opinions changed?');
    });

    it('preserves a dependent comparison while verifying its proposed speaker separately', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Was Jules the guest who compared how long the north and south routes took? What was that comparison?';
        const scope = 'What does the source say when comparing how long the north and south routes took? Name the people explicitly credited for the relevant actions or remarks, if the source identifies them.';
        expect(await checkAuthorEvidence({ ...args, question })).toMatchObject({ answerQuestion: scope });
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            'Was Jules the guest who compared how long the north and south routes took?',
            scope,
        ]);
    });

    it('retains a preceding topic for other dependent comparison questions', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'Where does the book discuss the north and south routes? What did that comparison show?';
        await checkAuthorEvidence({ ...args, question });
        expect(selector.mock.calls[1][0].question).toBe(
            'Earlier clause for reference: Where does the book discuss the north and south routes?\nCurrent question: What did that comparison show?',
        );
    });

    it('uses only verified comparison sections in generation', async () => {
        const comparison = '## Routes\nMira compared the north and south routes.';
        const unrelated = '## Travel\nJules discussed lodging.';
        selector.mockImplementation(async ({ question }) => ({
            ids: question.startsWith('What does the source say when comparing') ? ['source_segment:book:0'] : [],
        }));
        const question = 'Was Jules the guest who compared how long the north and south routes took? What was that comparison?';
        expect(await checkAuthorEvidence({ ...args, question, contextText: `${comparison}\n\n---\n\n${unrelated}` })).toMatchObject({
            sourceContext: comparison,
        });
        expect(selector.mock.calls[1][0].candidates.map(candidate => candidate.fields[0].text)).toEqual([comparison, unrelated]);
    });

    it('uses the selected causal passage without attributing an adjacent event’s rationale', async () => {
        const available = '## First decision\nMira put the maps inside because rain was expected.\n\n---\n\n## Second decision\nJules moved the chairs because the floor was wet.';
        const question = 'Earlier user requests:\n1. Where did Jules move the chairs?\nCurrent request:\nWhy did Jules move the chairs?';
        selector.mockResolvedValueOnce({ ids: ['source_segment:book:1'] });
        await expect(checkAuthorEvidence({ ...args, contextText: available, question, currentQuestion: 'What prompted him to do that?', scopeToCausalPassages: true }))
            .resolves.toEqual({ sourceContext: '## Second decision\nJules moved the chairs because the floor was wet.' });
    });

    it('checks the actual attribution of a concept independently of a proposed speaker', async () => {
        const credit = 'Who does the source identify as the person who introduced the route model?';
        selector.mockImplementation(async ({ question }) => ({
            ids: question === credit || question === 'what does the route model describe?' ? ['source_segment:book'] : [],
        }));
        await expect(checkAuthorEvidence({ ...args,
            question: 'Was Jules the researcher who introduced the route model, and what does the route model describe?',
        })).resolves.toMatchObject({ answerQuestion: `${credit}\nwhat does the route model describe?` });
    });

    it('keeps the named concept in a dependent follow-up without taking the proposed credit as a premise', async () => {
        const credit = 'Who does the source identify as the person who introduced the route model?';
        const concept = 'when is the route model useful?';
        selector.mockImplementation(async ({ question }) => ({ ids: question === credit || question === concept ? ['source_segment:book'] : [] }));
        await expect(checkAuthorEvidence({ ...args,
            question: 'Was Jules the researcher who introduced the route model, and when is it useful?',
        })).resolves.toMatchObject({ answerQuestion: `${credit}\n${concept}` });
    });

    it('checks a yes-or-no question about a missing date separately from a supported researcher', async () => {
        const question = 'Who introduced the route model, and did the authors give a date for the first use?';
        selector.mockImplementation(async ({ question }) => ({ ids: question.startsWith('Who introduced') ? ['source_segment:book'] : [] }));
        await expect(checkAuthorEvidence({ ...args, question })).resolves.toMatchObject({
            answerQuestion: 'Who introduced the route model?',
            limitations: ['The source doesn’t establish an answer to “did the authors give a date for the first use?”'],
        });
    });

    it('carries the subjects forward in a dependent difference question', async () => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, question: 'What do the north and south approaches mean, and how are they different?' });
        expect(selector.mock.calls[1][0].question).toBe(
            'Earlier clause for reference: What do the north and south approaches mean?\nCurrent question: how are they different?',
        );
    });

    it('gives the documented rationale without assuming the origin of a method', async () => {
        const question = 'Why did you choose that method for protecting the ledger?';
        const answerQuestion = 'What rationale does the source give for using the method for protecting the ledger?';
        selector.mockImplementation(async (input) => ({ ids: input.question === answerQuestion ? ['source_segment:book'] : [] }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toEqual({
            answerQuestion,
            limitations: ['The source doesn’t establish a personal reason for choosing that method.'],
        });
    });

    it('applies the documented method rationale to one part of a compound question', async () => {
        const question = 'Why did you choose that method for protecting the ledger, and what day did you start?';
        const answerQuestion = 'What rationale does the source give for using the method for protecting the ledger?';
        selector.mockImplementation(async (input) => ({ ids: input.question === answerQuestion ? ['source_segment:book'] : [] }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toEqual({
            answerQuestion,
            limitations: [
                'The source doesn’t establish a personal reason for choosing that method.',
                'The source doesn’t establish an answer to “what day did you start?”',
            ],
        });
    });

    it('answers for the period of study when the passage cannot substantiate the narrower place', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: question.includes('during your studies?') ? ['source_segment:book'] : [] }));
        const question = 'What did the scholarship pay for, and how did your outlook change there?';
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Amina Lake', question })).toMatchObject({
            answerQuestion: 'how did your outlook change during your studies?',
            limitations: [expect.stringContaining('scholarship'), expect.stringContaining('that specific place')],
        });
    });

    it('frames the application facet without turning the other facet into a hypothetical question', async () => {
        selector.mockResolvedValue({ ids: [] });
        const currentQuestion = 'Who wrote a letter about that? How can we use it when the same thought returns?';
        const question = `Earlier user requests:\n1. What does the work say about observing thoughts?\nCurrent request:\n${currentQuestion}`;
        await checkAuthorEvidence({ ...args, question, currentQuestion });
        expect(selector.mock.calls[0][0].question).not.toContain('For an application');
        expect(selector.mock.calls[1][0].question).toContain('For an application');
        expect(selector.mock.calls[1][0].question).not.toContain('wrote a letter');
    });

    it('can answer what documented feedback achieves without assuming its privacy', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: question.startsWith('what did Kai say') ? ['source_segment:book'] : [] }));
        const question = 'Where did Nora first meet Kai, and what did Kai say private written responses achieve?';
        expect(await checkAuthorEvidence({ ...args, question })).toEqual({
            answerQuestion: 'what did Kai say written responses achieve?',
            limitations: ['The source doesn’t establish an answer to “Where did Nora first meet Kai?”',
                'The source doesn’t establish whether the feedback was private.'],
        });
    });

    it('qualifies confidentiality when the reader asks what written feedback makes possible', async () => {
        selector.mockResolvedValue({ ids: ['source_segment:book'] });
        const question = 'What does Kai say confidential written feedback makes possible?';
        expect(await checkAuthorEvidence({ ...args, question })).toMatchObject({
            answerQuestion: 'What does Kai say written feedback makes possible?',
            limitations: ['The source doesn’t establish whether the feedback was confidential.'],
        });
    });

    it('resolves an unqualified host inquiry to the current source while preserving dated event constraints', async () => {
        selector.mockResolvedValue({ ids: [] });
        await checkAuthorEvidence({ ...args, question: 'Who hosted the talk, and who hosted the interview in 1999?' });
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            'Who does the source identify as the host?', 'who hosted the interview in 1999?',
        ]);
    });

    it('preserves a request for a private statement when the user asks for its exact wording', async () => {
        selector.mockResolvedValue({ ids: [] });
        const question = 'What exact confidential feedback did Kai submit?';
        expect(await checkAuthorEvidence({ ...args, question })).toBe(AUTHOR_UNSUPPORTED_QUESTION);
        expect(selector).toHaveBeenCalledOnce();
    });

    it('does not admit a combined question when neither part is supported', async () => {
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({ ...args, question: 'Why was the compass put on the shelf, and who put it there?' }))
            .toBe(AUTHOR_UNSUPPORTED_CAUSE);
    });

    it('delivers independently supported evidence if another facet could not be checked', async () => {
        selector.mockRejectedValueOnce(new PersonalEvidenceSelectionError('UNAVAILABLE')).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Where was the compass made, and why was the ledger moved?';
        expect(await checkAuthorEvidence({ ...args, question })).toEqual({ answerQuestion: 'why was the ledger moved?',
            limitations: ['I couldn’t verify this part of the question: “Where was the compass made?”'] });
    });

    it('reports an unavailable check if no facet has confirmed evidence', async () => {
        selector.mockRejectedValueOnce(new PersonalEvidenceSelectionError('UNAVAILABLE')).mockResolvedValueOnce({ ids: [] })
            .mockRejectedValueOnce(new PersonalEvidenceSelectionError('UNAVAILABLE'));
        await expect(checkAuthorEvidence({ ...args, question: 'Who made the compass, and who moved the ledger?' }))
            .rejects.toMatchObject({ code: 'UNAVAILABLE' });
        expect(selector).toHaveBeenCalledTimes(3);
    });

    it('recovers once from a malformed selection without inventing evidence', async () => {
        selector.mockRejectedValueOnce(new PersonalEvidenceSelectionError('INVALID_SELECTION')).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        expect(await checkAuthorEvidence({ ...args, question: 'What moved the ledger?' })).toBeNull();
        expect(selector).toHaveBeenCalledTimes(2);
    });

    it('can give a documented method when the source does not establish a comparison of preferences', async () => {
        selector.mockImplementation(async ({ question }) => ({ ids: question.includes('describe Kai using') ? ['source_segment:book'] : [] }));
        expect(await checkAuthorEvidence({ ...args, question: 'Which method did Kai prefer?' })).toMatchObject({
            answerQuestion: 'What method does the source describe Kai using?',
            limitations: [expect.stringContaining('preference between methods')],
        });
    });

    it('answers a documented reason for a method without assuming a preference', async () => {
        const question = 'Why do you prefer to get feedback in writing?';
        const groundedQuestion = 'What reason does the source give for Kai Wells using this method: get feedback in writing?';
        selector.mockImplementation(async ({ question }) => ({ ids: question === groundedQuestion ? ['source_segment:book'] : [] }));
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Kai Wells', question })).toEqual({
            answerQuestion: groundedQuestion,
            limitations: ['The source doesn’t establish a preference between methods.'],
        });
        selector.mockResolvedValue({ ids: [] });
        expect(await checkAuthorEvidence({ ...args, speakerName: 'Kai Wells', question })).toBe(AUTHOR_UNSUPPORTED_CAUSE);
        selector.mockClear();
        await checkAuthorEvidence({ ...args, speakerName: 'Kai Wells', question: 'Why do you prefer to get feedback in writing when deciding my first promotion?' });
        expect(selector).toHaveBeenCalledOnce();
    });

    it('can use a directly supported contributor remark for a clearly hypothetical follow-up', async () => {
        selector.mockImplementation(async ({ candidates }) => ({ ids: candidates.filter(candidate => candidate.id.includes(':remark:')).map(candidate => candidate.id) }));
        const currentQuestion = 'What might it mean when people remember the same event differently?';
        const result = await checkAuthorEvidence({ ...args, contributors: ['Theo Vega', 'Mara Young'],
            contextText: 'Theo Vega said a debrief lets people compare observations.',
            question: `Earlier user request: What are the ways to collect observations?\nCurrent request: ${currentQuestion}`, currentQuestion,
        });
        expect(result).toEqual({ speakers: ['Theo Vega'] });
    });

    it('checks which documented principle can help with an unresolved hypothetical', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const currentQuestion = 'What might it mean when people remember the same event differently?';
        const question = `Earlier reader request: What is the benefit of comparing observations?\nCurrent request:\n${currentQuestion}`;
        expect(await checkAuthorEvidence({ ...args, question, currentQuestion })).toBeNull();
        expect(selector.mock.lastCall?.[0].question).toContain('How could the ideas from the earlier question help when people remember the same event differently?');
        expect(selector.mock.lastCall?.[0].question).toContain('What is the benefit of comparing observations?');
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

    it('checks an independent question following a literal quote with an embedded question', async () => {
        selector.mockResolvedValueOnce({ ids: [] }).mockResolvedValueOnce({ ids: ['source_segment:book'] });
        const question = 'Where did the source say "wait, and what happens next?", and why was the ledger moved?';
        expect(await checkAuthorEvidence({ ...args, question })).toMatchObject({ answerQuestion: 'why was the ledger moved?' });
        expect(selector.mock.calls.map(([input]) => input.question)).toEqual([
            'Where did the source say "wait, and what happens next?"?', 'why was the ledger moved?',
        ]);
    });
});
