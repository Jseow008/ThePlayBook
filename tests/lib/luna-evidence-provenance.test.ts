import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { RECORDED_LUNA_LOW_MODEL_CONFIG } from "../fixtures/retrieval/recorded-luna-low-config";
import { describe, expect, it } from "vitest";
import { PERSONAL_EVIDENCE_SELECTOR_LUNA_MODEL_CONFIG, buildPersonalEvidenceSelectionRequest, derivePersonalEvidenceSelectionIds, personalEvidenceSelectionRequestHash } from "@/lib/server/personal-evidence-selector";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const read = (p: string) => readFileSync(p, "utf8");

// Source reviews after 13 Dec are separate from the immutable hosted run.
// Pin every changed file. Any further edit requires another review.
const reviewedSources = new Map([
    // #443 / #444 editorial date and #452 content-keyed version notice.
    ["app/(public)/read/[id]/[[...slug]]/page.tsx", "0c3edff32130998524f271cdab28c43b5b750686ab3d41bcd3fae390990b8dde"],
    // Derive duration and retain deleted section IDs without changing speaker credits.
    ["app/admin/content/[id]/edit/page.tsx", "bb800100a82c1d78a66210fcabc605695d6d03868f062ccfcfa2c3590c19981c"],
    // Editorial field, reader cache version and share image metadata.
    ["lib/server/public-content.ts", "907bb0d19f5ee106bff47925a0d61a434b0ebd4345a255b7a9d81281dbaa3674"],
    // #452 Reader review only. The 13 Dec run predates the passage prompt
    // and explicit saved-exchange context. Live qualification remains deferred.
    // tests/api/author-chat.test.ts covers excerpt validation, owner and source
    // matching, private note exclusion and the ordinary author request path.
    // Local Author Chat review, 1 Jan. The selector checks whole-work starters
    // and the writer can continue a verified turn. No new hosted qualification.
    // 2 Jan local examples review focuses a verified example on one clear section.
    ["app/api/chat/author/route.ts", "b7a0931a25ce929b0cd18325528cae97d361eed03c267b6812d02b21a8a81ac9"],
    // 2 Jan local review adds one isolated section check after two empty overview results.
    ["lib/server/author-evidence.ts", "7c140d333963adc5d468d951bf6d4c515a089a4c2e5c46650d58a483461cb817"],
    // Phase 7.4 separates list and create rate limits only. No retrieval or indexing changes.
    // Require the original verified session before deleting all notes.
    // Phase 3 retains overlap, indexing and retrieval. Database quota, timing and error redaction reviewed.
    ["app/api/library/highlights/[id]/route.ts", "3a4866b525e8f8dfaaa9e0c7f1a7cae256b6c2d2fffe95dfd1d52dcde43841cd"],
    ["app/api/library/highlights/route.ts", "88e3d97426ffc76f3e1dac5cc91d4b420d656ce84c8de6dc1adb9277dc591ad7"],
    // Bind reflection reads and saves to the reader. Indexing and retrieval are unchanged.
    ["app/api/library/reflections/route.ts", "ce29efb917d8f23f31668c83a028de5d912efe501602b9ef480dc129c547b8a6"],
    // The Reader opens a source-scoped preview. Only an explicit follow-up
    // attaches a saved reply ID. Recovery includes the reading revision.
    // Phase 7.4 compact buttons insert the same two full questions. No request changes.
    // Phase 5 adds confirmation and session recovery. Same prompt text, scope, transport and request bodies.
    // Phase 6 focus and chat presentation only. Requests, retrieval and models are unchanged.
    // #464 compact viewport classes only. Passage starters, provider and request remain unchanged.
    // 1 Jan local review. Only a completed full-work turn can offer continuation.
    ["components/reader/AuthorChat.tsx", "547f3df6abb688f0bd4015c2f3375b807c37f4c46bfc0ec552a6e4d2517196f3"],
    ["components/reader/CompletionCard.tsx", "8a1c2d62e5764b202dd54b3e66acec7a905c2c5cb1b5cc09e30a5db1bc64458e"],
    // Playback holds the selected section until Follow. Source and reply IDs are unchanged.
    // Account changes reset the player and activity timer. No AI request changes.
    // Only progress tracking, save status and audio navigation changed in Phase 2.
    // Phase 6 focus and chat presentation only. Requests, retrieval and models are unchanged.
    ["components/reader/ReaderView.tsx", "d95180fd25cdc62e88beb65af5542ab643822f9807524876f9b0816178c634da"],
]);

describe("Luna recorded decisions remain bound to evaluated requests and adapter", () => {
    it("preserves the December 13 hosted evidence and checks later editorial and Reader changes separately", () => {
        const raw = read("docs/evidence/luna-none-library-answer-hosted-20261213.json");
        expect(sha(raw)).toBe("fbb38d1adf895894542205efa0c5cb2789c652b5acfd1ff16af83d88cf3b6b2f");
        const evidence = JSON.parse(raw);
        expect(evidence.modelConfig).toEqual(PERSONAL_EVIDENCE_SELECTOR_LUNA_MODEL_CONFIG);
        expect(evidence.hostedGatePassed).toBe(true);
        expect(evidence.productionUnchanged).toBe(true);
        expect(evidence.chatChecks).toEqual(expect.arrayContaining(["library", "notes", "author"]));
        expect(evidence.candidateProjectRef).not.toBe(evidence.productionProjectRef);
        expect(evidence.fixtureCleanupVerified).toBe(true);
        expect(evidence.candidateDeletionVerified).toBe(true);
        const hosted = Object.entries<string>(evidence.codeHashes);
        expect(hosted).toHaveLength(40);
        const changes = new Map<string, string>();
        for (const [path, digest] of hosted) {
            const current = sha(read(path));
            if (current !== digest) changes.set(path, current);
        }
        expect(changes).toEqual(reviewedSources);
    });
    it("keeps the local Author Chat suggestion review separate from hosted qualification", () => {
        const raw = read("docs/evidence/author-chat-suggestions-local-20270101.json");
        expect(sha(raw)).toBe("fdd6e2cc0e865ffc4afcedc2127e048294b7116091d16769e1654ecc1f1a5746");
        const local = JSON.parse(raw);
        expect(local.hostedVerification).toBe(false);
        expect(local.deployed).toBe(false);
        const followUp = read("docs/evidence/author-chat-skeptic-local-20270102.json");
        expect(sha(followUp)).toBe("9fbea93a7a1241553be4ab19cb3309d13b28332fae2f31bb534310338ca5f65d");
        const revision = JSON.parse(followUp);
        expect(revision).toMatchObject({ priorLocalReviewSha256: sha(raw), hostedVerification: false,
            deployed: false, productionWrites: false, model: local.model, reasoningEffort: local.reasoningEffort });
        const revised = ["lib/server/author-chat-memory.ts", "lib/server/author-evidence.ts"];
        expect(Object.keys(revision.codeHashes).sort()).toEqual(revised);
        const examples = read("docs/evidence/author-chat-examples-local-20270102.json");
        expect(sha(examples)).toBe("251777b904251fc741791d2547c4f02feb8493d5bf6d12d8fd4735e8d2736dd8");
        const focus = JSON.parse(examples);
        expect(focus).toMatchObject({ priorLocalReviewSha256: sha(followUp), hostedVerification: false,
            deployed: false, productionWrites: false, model: local.model, reasoningEffort: local.reasoningEffort });
        const focused = ["app/api/chat/author/route.ts", "lib/server/author-chat-memory.ts"];
        expect(Object.keys(focus.codeHashes).sort()).toEqual(focused);
        const objection = read("docs/evidence/author-chat-objection-local-20270102.json");
        expect(sha(objection)).toBe("9eb0ee6345086455f1e1de73a40bae9ba4837df2ae2a7b512839ca5c6bc10d80");
        const stance = JSON.parse(objection);
        const memory = "lib/server/author-chat-memory.ts";
        expect(stance).toMatchObject({ priorLocalReviewSha256: sha(examples), previousMemoryHash: focus.codeHashes[memory],
            hostedVerification: false, deployed: false, productionWrites: false,
            model: local.model, reasoningEffort: local.reasoningEffort });
        const followUps = read("docs/evidence/author-chat-followups-local-20270102.json");
        expect(sha(followUps)).toBe("c481f05c20d724c7258f7d9f22e2f6a8705a569627f98621f1d691c7565daf03");
        const coverage = JSON.parse(followUps);
        expect(coverage).toMatchObject({ priorLocalReviewSha256: sha(objection), previousMemoryHash: stance.memoryHash,
            hostedVerification: false, deployed: false, productionWrites: false,
            model: local.model, reasoningEffort: local.reasoningEffort });
        for (const [path, digest] of Object.entries(local.codeHashes)) {
            if (revised.includes(path)) expect(revision.previousHashes[path], path).toBe(digest);
            const before = revised.includes(path) ? revision.codeHashes[path] : digest;
            if (focused.includes(path)) expect(focus.previousHashes[path], path).toBe(before);
            const reviewed = focused.includes(path) ? focus.codeHashes[path] : before;
            expect(sha(read(path)), path).toBe(path === memory ? coverage.memoryHash : reviewed);
        }
    });
    it("preserves every historical low-reasoning response without relabeling it as none", () => {
        const raw = read("docs/evidence/luna-low-quality-20261001.json");
        const evaluated = JSON.parse(raw);
        const fixture = JSON.parse(read("tests/fixtures/retrieval/provider-selections-v2-luna-low.json"));
        const baseline = JSON.parse(read("tests/fixtures/retrieval/provider-selections-v2-selector-v4.json"));
        const adapter = read("scripts/experiments/luna-final-phase.ts");
        const production = read("lib/server/luna-final-phase.ts");
        expect(evaluated.complete).toBe(true);
        expect(evaluated.failure).toBeNull();
        expect(evaluated.totals.calls).toBe(168);
        expect(fixture.sourceSha256).toBe(sha(raw));
        expect(fixture.modelConfig).toEqual(RECORDED_LUNA_LOW_MODEL_CONFIG);
        expect(fixture.modelConfig).not.toEqual(PERSONAL_EVIDENCE_SELECTOR_LUNA_MODEL_CONFIG);
        expect(evaluated.adapterSha256).toBe(sha(adapter));
        expect(adapter.slice(adapter.indexOf("import "))).toBe(production.slice(production.indexOf("import ")));
        expect(evaluated.harnessSha256).toBe(sha(read("scripts/experiments/selector-luna-phase-quality.ts")));
        expect(evaluated.baselineSha256).toBe(sha(read("tests/fixtures/retrieval/provider-selections-v2-selector-v4.json")));
        expect(fixture.records).toHaveLength(168);
        const seen = new Set<string>();
        for (const record of fixture.records) {
            const key = record.caseId + ":" + record.run;
            expect(seen.has(key)).toBe(false); seen.add(key);
            const original = evaluated.records.find((x: { caseId: string; run: number }) => x.caseId === record.caseId && x.run === record.run);
            const input = baseline.capturedInputs.find((x: { caseId: string }) => x.caseId === record.caseId);
            const prepared = buildPersonalEvidenceSelectionRequest(JSON.parse(input.request.prompt));
            expect(record.evaluatedInputSha256).toBe(sha(JSON.stringify({ request: prepared.canonical, config: evaluated.candidate })));
            expect(record.evaluatedInputSha256).toBe(original.inputSha256);
            expect(record.inputSha256).toBe(personalEvidenceSelectionRequestHash(prepared.canonical, fixture.modelConfig));
            expect(record.providerOutput).toEqual(original.providerOutput);
            expect(record.usage).toEqual(original.usage);
            expect(record.model).toBe(fixture.modelConfig.model);
            expect(record.provider).toBe(fixture.modelConfig.provider);
            expect(record.outcome).toBe("complete");
            expect(derivePersonalEvidenceSelectionIds(record.providerOutput, prepared.request)).toEqual(record.output.ids);
        }
        for (const input of baseline.capturedInputs) for (const run of [1, 2, 3]) expect(seen.has(input.caseId + ":" + run)).toBe(true);
    });
});
