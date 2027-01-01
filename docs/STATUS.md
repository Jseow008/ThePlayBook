## 2027-01-02 SGT | Author Chat examples and rebuttals

Candidate **4eaf34e2** on **codex/author-chat-examples** in ~/.codex/worktrees/fix-library-evidence-routing/Lifebook, based on 238610b1 (#465). Carries forward 326529dd, 53e2b959, 67015dbc and 2dfba85d. Model, settings, prompt templates and button wording unchanged. No schema or data change. Full exchanges are authenticated against the current reader and work before focus changes. Only application examples can narrow a uniquely matched section. A work’s main argument may have examples in later chapters.

[Local evidence](evidence/author-chat-followups-local-20270102.json) covers three builds with 120, 46 and 67 completed two-turn browser conversations. All 12 combinations were exercised on each of 13 titles across these builds. The latest build covered all combinations on one book, one group podcast and one video, plus 31 additional cases. In 9 targeted replays, both requested examples and the biography were direct three times each. For eight selected historical openings the original baseline declined seven. The candidate answered all eight including the reported core → counterargument sequence on all three formats.

**Limit on the quality result.** One additional multi-topic podcast exchange repeated the objection instead of challenging it in five replays. A different opening on the same episode did produce a direct reply. Trimming to a clause, whole-history replay and supplying just the relevant chapters were unreliable and were excluded. A video countered the main objection more directly than its last subpoint. These are relevance observations, not a claim that every answer is accurate. Development, browser and comparison runs together used an estimated US$0.1053 at 1,086 local Luna calls. No real Gemini call ran. Local transcripts and the searchable report are in out/author-memory/ExampleReview.html.

Build, typecheck, lint, dependency audit, 34 capacity tests and the unit suite passed. Two suite attempts encountered system sleep. The affected files and full suite passed after recovery, with 3,517 passed and 329 skipped. All 135 migrations ran on a disposable local project. Three signed-in P1 checks and seven smoke checks passed including Admin. The P1 Notes replay used deterministic local vectors. Temporary account count returned to zero. The owner authorized a one-release exception to paid hosted Supabase verification as in #463. Record this and the remaining parity risk before release. Next steps are PR scope, cloud checks, preview and a release decision on the multi-topic limitation. No live changes at this checkpoint.

## 2027-01-02 SGT | Author Chat skeptic follow-up, local only

Local commit **53e2b959** on **codex/author-chat-skeptic** in ~/.codex/worktrees/fix-library-evidence-routing/Lifebook. Base 238610b1 (#465) with the previous local continuity fix carried forward as 326529dd. No push, PR, hosted verification, production write or deployment. The Gemini and Luna configuration, prompt templates and suggestion text are unchanged. Author Chat did not call Gemini.

The complete previous exchange is authenticated before choosing a verbatim excerpt for the skeptic → counterargument pair. This prevents the writer from arguing against the speaker’s closing defence. Other follow-ups still get the full previous reply. Explicit replies and contracted reporting verbs have regression coverage. A separate multi-topic overview failure led to one extra support check on the longest titled section only after two empty selections. Factual requests do not use this fallback. Six supported examples and three negative controls passed in isolation.

[Local regression evidence](evidence/author-chat-skeptic-local-20270102.json) includes five prior answers and the contexts sent to Luna. In an interleaved comparison with the version hidden during grading, the two original misses improved from 1 to 10 direct replies out of 10. Across five examples, 8 of 25 became 24 of 25. Dropping the prior question lost context. Keeping just the newest independently introduced objection performed worse on fresh examples, 18 vs 20 direct out of 22. The first three compiled rounds had 119, 120 and 120 completed pairs. They had 9, 6 and 9 direct skeptic rebuttals out of 10. A local highlights gateway reset in round two cleared on retest. Round three exposed a switch of sides in one paragraph. Separating the response gave 6 of 8 direct answers on constructed development openings, up from zero. Both versions missed the same tiny-habit question twice. An earlier set of 32 replays included four mixed replies. Their input excerpts are unchanged.

Final compiled reader run used 10 published titles and all 12 combinations per title. All 120 conversations completed with 240 fresh Luna answers. It covered 48 book, 36 podcast and 36 video pairs, 60 desktop Chromium, 60 narrow touch WebKit, 80 guests, 40 signed-in and 20 reloads. One additional pilot attempt hit the five-operation guest limit after reusing an earlier synthetic client. Only the incomplete pair had to be repeated. The isolated client passed with quotas unchanged. Both core → counterargument and skeptic → counterargument gave 10 of 10 direct replies. All five fixed objections passed three times each. Six separately recorded genuine habits openings received direct new replies. Two examples were partial on review. Thinking in Bets mixed advice before and after a decision. Friendship Without Scorekeeping illustrated an earlier point on criticism instead of the closing friendship boundary. Other replies had a relevance screen, not exhaustive claim verification. No claim of perfect consistency.

Build, type check and lint passed. Vitest passed 3,485 with 329 skipped. All 34 capacity harness checks passed. Existing Sentry import and CSS optimization warnings remain. The isolated local database had zero users at teardown. Its containers, volumes, network, credentials, proxy, rate limiter and local reader were removed. The ignored out/author-memory/SkepticReview.html contains the replies, ratings, screenshots and earlier failures. Desktop and narrow report checks passed. Accounting in out/author-memory/s-results-final.json covers 2,448 metered Luna calls for this task, 5,527,845 input tokens including 5,274,271 cached and 335,039 output, estimated US$0.252. The final reader set used 367 calls including the pilot limit attempt, approximately US$0.036. Median follow-up 2.875 seconds, p95 4.460 seconds. Elapsed about 64 minutes. One agent, no delegated review, Codex usage unknown.

Hold deployment. No pending permission for local work. If further hardening is requested, independently test examples against the final substantive point and decision timeline, using the two partials as regressions. Hosted verification and release review remain outstanding before promotion.

## 2027-01-01 | Author Chat suggestion continuity, local only

Local candidate `5d1ca35c` on `codex/author-chat-conversation-memory` in `~/.codex/worktrees/fix-library-evidence-routing/Lifebook` from `a1e2ddbe` (#464). No PR, hosted verification, migration or deployment. The pre-change Deep Work core answer led to a refusal before generation. The previous route checked the reader's questions without the actual answer and the writer could no longer see its previous point. The fix authenticates a completed exchange against the conversation, signed-in account or guest mode, source revision, saved reply ID and speaker credits. The previous answer goes to the writer only. New factual requests still require evidence. Unverified and older replies need a fresh answer for the full-work controls. Preserve the existing signing configuration on promotion. The four starters, three follow-ups, prompts, Luna settings and Gemini are unchanged.

Early rounds completed 71 of 72 pairs. The multi-topic overview was rejected on one of 23 identical requests. A later typed application lost context and two simulated guest pairs would have needed six requests. The disposable database confirmed its default limit of five. On empty overview selection the route can check individual sections once. For guided follow-ups with the same verified overview and named speaker, the server reloads the source and reuses admission. The [local review](evidence/author-chat-suggestions-local-20270101.json) records 108 of 108 independent browser pairs on nine published titles, 216 complete replies, 18 reloads and two extra section checks. Each follow-up made one Luna request. The matrix used local identity, data and quota fixtures. The initial suite flagged the changed code fingerprints. The later source review is pinned separately and the December hosted record remains immutable.

Passed 319 focused checks, the production build, typecheck, lint, 3,452 full-suite tests (329 skipped) and 34 capacity harness tests. The full suite includes 48 deterministic reader-to-route combinations and independent checks for source changes, incomplete turns, switched topics, repeat clicks, neutral narration and unsupported details. The build retained existing Sentry import and CSS warnings. Local compiled rehearsals needed an isolated schema with all migrations, restricted reader configuration, HTTPS for WebKit and a temporary anonymous activity key.

Compiled `/read` completed 49 independent local sessions with real Luna, local Auth, Postgres and Redis. All 12 pairs ran on Deep Work, the Dana White interview, The Life of the Church and the business leaders panel, plus a guest check on a second multi-guest episode. The controls worked in 24 guest and 25 signed-in sessions. Those runs used 147 provider calls. All local test users were deleted and the disposable stack, volumes, networks and credentials were removed. Additional tests covered 53 turns including four expected refusals. In five separate tests with the first selection forced empty, real Luna found section support for four works and declined a credits-only source. The usage log estimates US$0.224 across all 2,091 provider calls, including development.

All 13 core-to-counterargument checks across both groups returned substantive objections. In two of 13 skeptic-to-counterargument pairs the reply expanded the objection instead of clearly rebutting it (browser panel and compiled video). Retain this distinction between delivery and answer quality. The unchanged question can point to either side of a mixed reply. The searchable local report is in ignored `out/author-memory/Review.html` alongside the check results and usage log. No release requested. If advancing, decide which side that follow-up should challenge, run a fresh semantic check, then verify the actual release candidate in isolation before any promotion.

## 2027-01-01 | Phase 7 nightly verification and release

Worktree `netflux-phase7-release`, branch `codex/phase7-nightly-verification` from `a1e2ddbe` (#464). Keep the seven deployed rectifications intact. No product, schema, data, AI or permission changes. Do not replay #464. The one-time hosted branch exception applies to this release only.

The [December 30 nightly](https://github.com/Jseow008/ThePlayBook/actions/runs/52735774981) reported 56 failures and 120 skips. Nightly lacked the local service key and restricted snapshot worker. Three sibling runs hit the 45-minute limit. Use the same disposable setup as CI and two independent shards. The compiled public journeys run once. Keep all six projects, browser timeouts, retries and per-job limit. Six new or expanded checks failed before the fix. A local Bash validation check exposed a missing-key case, now explicitly rejected. All 92 targeted checks, lint, types, migration versions and 34 capacity tests passed. Playwright discovery confirmed 456 unique cases, two disjoint sets of 228.

Next verify both reports against the complete selection, repeat the nightly workflow, run the isolated device and signed-in journeys, inspect performance, required gates and preview, then squash the verified tree. Record final evidence, limitations and production checks in the PR. Revert the workflow change through a PR if needed. No database rollback is involved.

## 2027-01-01 | PR #464 revision response migration

Same worktree and branch. Applied the function-only correction once after disposable verification of `be67affe`. Renamed the tested migration to match its recorded version `20270101121718`. SQL is unchanged. The compact Ask and tablet audio probes passed after using whole-pixel heights and a longer synthetic article. The extra WebKit account-switch check observed background requests on one tablet. Disable automatic filter prefetch for URLs containing a search term. Confirm the six two-account checks on the final tree. Do not replay. Rerun the final checks, inspect scope, squash and verify deployment. Record results in the PR.

## 2027-01-01 | PR #464 device rehearsal

Same release worktree and branch. On `f5794caa` lint, typecheck, security and 15 read-only preview checks passed. Both disposable runs found an Admin save timeout followed by pool exhaustion, a clipped nine-line Author draft at 230px and a tablet fixture that left the full player onscreen. The first three compiled signed-in journeys passed. WebKit needs secure loopback transport for Auth and PostgREST.

The original plan assumed no migration. The [Supabase retry issue](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b) requires a function-only correction. Change the three explicit save conflicts from 40001 to PT409. Keep signature, grants, row and advisory locks and exact save receipts. Preserve client compatibility with both codes. The live function body matches migration 20261227144527. Recover the prior definition from that migration if necessary. Extend the compact composer to Author chat and the landscape test to nine lines. Local lint, types, 84 focused tests and 135 unique migration versions passed.

Before promotion, repeat database and browser checks including real conflicts, verify the exact migration and compare history, permissions and definition after application. Record the assigned version, final tree, production verification and limitations in the PR. Use the approved one-time hosted branch exception. No production fixtures.

## 2027-01-01 | PR #464 security check

Same worktree and branch. First candidate `c93c1e3e` matched tree `1a20ed88` and GitHub scope. The [production dependency audit](https://github.com/Jseow008/ThePlayBook/actions/runs/53131060534) blocked four ws advisories. Update only the two transitive lockfile entries to 8.23.4 and 7.5.16, keeping audit policy unchanged. Re-run checks on the final candidate. Production preflight matched 134 migration versions and recorded SQL, and five read-only permission checks passed.

The initial local Node 24 suite had 3,358 passes, 329 skips and 11 failures. The two audio tests passed using system FFmpeg, which was missing from the cached modules. Recheck the multipart upload suite and the Landing timing failure under CI Node 22 without increasing timeouts. Verify both engines, signed-in P1 and the preview before promotion. Record results in the PR.

## 2027-01-01 | Device review follow-up for Phases 1 to 5

Worktree `release`, branch `codex/device-review-rectification`. The GitHub connector supplied main `c9330c28` (#463). The local archive plus the 35 main patches reproduced tree `f62eb7f9` after direct Git TLS failed. Publish against the verified GitHub parent and match the entire application tree. Phase 6 already named the mobile Admin controls and expanded the Reader New chat touch area.

Reset pending and settled Search intent when the confirmed reader changes. Keep unsaved Admin edits in the original tab, guard reload, support manual copying and open the latest revision separately. Distinguish revision conflicts in the existing 409 response. Keep sending and reflection controls visible on short screens and ignore synthetic sidebar hover on touch tablets. No schema, write semantics, dependencies, AI providers, indexing or retrieval changes.

Seven new assertions failed on the previous tree. Isolated a shared pointer mock and pending filter state in the tests. The focused reruns passed, including all 48 Search and navigation cases. Lint, types, 34 capacity tests and 134 unique migrations passed. Next verify full CI, the compiled P1 journeys, both browser engines, preview and production. Record final commits and outcomes in the PR. The owner approved the hosted Supabase branch exception for this release only. Use disposable services and offline embeddings. No production fixtures, paid branch or metered provider calls. Rollback by reverting the application squash.

## 2026-12-28 | Phase 6 compact layout follow-up

Same worktree and branch, PR #463. The [first candidate rehearsal](https://github.com/Jseow008/ThePlayBook/actions/runs/52205071941) passed all three P1 journeys, simulated retries, passage focus return and the 320 × 460 composer checks. Its 36 scans found a remaining 4.39:1 Admin contrast ratio, a scrollable tour panel without a keyboard stop and motion outside the app shell. The application did not request a snapshot during initial hydration. The explicit availability probe returned 429 and mobile Library sync observed a separate 429.

Scope the darker muted colour inside the Admin dashboard and workbench. Include the portal in reduced motion handling and make the active slide scrollable by keyboard, with enough room for its media. Repeat the same rehearsal on the updated tree, including a Page Down check. No change to release scope or exception.

## 2026-12-28 | Phase 6 accessibility and interaction review

Worktree `netflux-phase6-accessibility`, branch `codex/phase6-accessibility`, local implementation `9852e2a4`. GitHub main `3da9a09e` (#462) and the clean local base `037f87fc` share tree `f7376801`. Use the GitHub parent and verify the full tree before publication because direct Git DNS is unavailable.

Four regression tests reproduced missing chat announcements and dialog keyboard failures. The [initial browser audit](https://github.com/Jseow008/ThePlayBook/actions/runs/52202680062) reached 24 states. Admin returned 404 because the isolated runner lacked an allowed address. The [loopback rerun](https://github.com/Jseow008/ThePlayBook/actions/runs/52203436813) captured 30 states including signed-in Admin. Checked the screenshot archives against their SHA-256 digests. The tour had 10px inactive targets, chat errors measured 1.93:1 and closing passage chat returned focus to the document body. The audit also identified unnamed form fields, icon-only Admin actions and low-contrast Admin text. No change to deployed access rules.

Keep keyboard focus within dialogs, return to the selected section, announce request transitions without reading streamed text and improve tap areas, navigation and contrast. Keep transport, prompts, model configuration, retrieval, indexing and database behaviour unchanged. Reviewed two Reader source hashes independently of the original AI evidence.

528 focused tests, lint, type checking, 34 capacity tests, 134 migration versions and the whitespace check passed. The broad run alongside static checks timed out once waiting for the unchanged publication review control. All 28 ContentForm tests passed alone. The full four-worker repeat passed 3,329 tests with 329 skipped, using the original assertions and timeouts. Two local listener suites require CI.

Next verify scope, security, full CI, preview, the three compiled P1 journeys and desktop and mobile accessibility on the final tree. Use disposable services and deterministic embedding substitution. The owner authorised a one-time hosted Supabase verification exception for this release. No paid branch, production test writes or metered AI calls. Revert the application squash if needed. No database rollback.

## 2026-12-28 | Phase 5 chat sessions and draft recovery

Worktree `netflux-phase5-chat`, branch `codex/phase5-ai-chat-recovery`, local implementation `52e828d6`. GitHub main `90f7ad2d` (#461) and local base `55f55248` share tree `f5b6753d`. Direct Git DNS unavailable. Use the GitHub parent and verify the published tree.

Protect unfinished questions from passage suggestions, New chat, temporary session failures and Enter during text composition. Keep unsent edits to personal notes on saved replies in this tab for the same account and reply. Require an authorised read, keep the original edit version, protect newer typing against delayed receipts and clear drafts on cancellation, confirmed save, account switch or sign-out. A failed list refresh must not imply an empty library. No migration, model, prompt, indexing, retrieval or provider change.

Reproduced the regressions, including a stale display when a confirmed save was followed by a failed GET. The initial broad suite flagged the Reader source digest. Reviewed the client diff and updated only the separate source review pin. Historical hosted evidence is unchanged. Final focused run passed 322 tests, broad local run passed 3,323 with 329 skipped, excluding two suites that require listener permissions. Types, lint, 34 capacity checks, 134 unique migration versions and whitespace passed.

Next verify PR scope, full CI, both listener suites, security, Vercel preview, all three compiled P1 journeys and desktop and phone draft recovery with disposable services. Local Docker and listening are restricted. The owner authorised one exception to isolated hosted verification for this release only. No paid branch. Record the evidence and deployment verification in the PR.

## 2026-12-27 | Phase 4 browser follow-up

Same worktree and branch, PR #461 at `75823bbd` (local `e1f33fa5`). The recorded migration passed replay, scope, security and preview. Compiled journeys passed 18/18. In the responsive suite the desktop and phone Admin tests both found the original text appended to the first replacement. This happened on every attempt. The saved timestamps matched. The other cases had 348 passes, four retry passes and 96 skips.

Protect prefilled inputs until React is ready. A new server-to-client component test failed before this change. Use explicit Select All and assert the text before saving, on the request and in storage. Keep both saves and the original publication assertions intact. All 89 focused tests, lint and types passed. Next run the complete checks and verify both browser cases separately. No further migration is needed.

## 2026-12-27 | Phase 4 migration applied once

Same worktree and branch, PR #461 at `9ce58c06` (local `965484a7`). PR scope, catalog and Security Validation passed. The disposable replay included the new function and all 24 continuity and concurrent version tests passed. Vercel preview served login, Browse, Reader and shallow health and blocked anonymous Admin access.

Verified scheduled backup metadata and retained the original function definition. Read-only preflight matched all 133 recorded migrations and isolated one pending function. Applied `20261227144527_return_admin_revision_receipt.sql` once via the migration connector and reconciled the assigned version with no SQL changes. All 134 versions and statement sets matched afterwards. All 14 expected schema fingerprints and five permission checks matched. The single informational security advisor finding is unchanged. Do not replay. Run the full checks on the final name, inspect scope, squash and confirm production. The release record belongs in #461.

## 2026-12-27 | Phase 4 Admin publishing and versions

Worktree `netflux-phase4-admin`, branch `codex/phase4-admin-publishing`, local implementation `f71da43e`. GitHub main `6035db2a` (#460) and the local base `1db8fd5f` share tree `e9974979`. Direct Git DNS unavailable. Publish the inspected tree with the actual GitHub parent.

Draft saves return the exact locked timestamp. A second save uses that revision. Recheck the saved draft at review and both summaries at publication. Editing, an unresolved upload or uncertain confirmation prevents a stale publish. Keep the two actions separate. Clear obsolete audio timings in the same write and surface publication warnings. Preserve the original and personal records.

Ten regression cases failed before the fix. Final focused suite passed 88 tests. The broader local run passed 3,302 with 329 skipped before the final focused additions, excluding two listener suites that require loopback access. Types, lint, 34 capacity checks, migration versions and whitespace passed. Local Docker and listening are restricted. Next verify the disposable CI replay, revision conflicts, desktop and mobile publication, then check the release target. The owner authorised one hosted verification exception for this release only. No paid branch. Reconcile any version assigned by the migration connector before merge. Record release evidence in the PR.

## 2026-12-27 | Phase 3 report-only header follow-up

Same worktree and branch. PR #460 at `29c0d675` (local `38554d0a`) passed scope, security, quota, clean CI and 18 compiled public cases. Signed-in Library, mobile Save and Send, edited citation, CSP, guest reload and interrupted Save passed on disposable services. Retry after losing an acknowledged insert confirmed the same row in 422 ms. No live AI. See the PR for evidence.

The development-server responsive suite had 347 first-pass successes, five retry passes and 92 skips. One iPhone-sized save was pending at 5.18 seconds with the draft intact and no persisted row at follow-up. The retry closed in 222 ms. Root cause not established. Two compiled six-viewport diagnostics (12 saves each) confirmed single rows within five seconds but failed the final console guard. Isolated both missing Vercel telemetry assets on loopback and an ignored upgrade directive in report-only CSP. Omit that directive only from the diagnostic header. Keep enforced CSP unchanged. Recheck the compiled Reader with the telemetry stand-ins, original error guard and five-second deadline. Record final CI, cleanup and any failures on #460. Release remains on hold.

## 2026-12-27 | Phase 3 activity, diagnostics and note reliability

Worktree `netflux-phase3-reliability`, branch `codex/phase3-reliability`. GitHub main `ed1859c3` (#459) and local `37dcf272` share tree `2d54c027`. Direct Git DNS failed. Publish the four reviewed trees via GitHub on the actual main parent. The first three published commit objects are `44e36290`, `df15a9b4` and `83645cd0`. The fourth adds scoped Reader cache updates, read retry bounds, tests and this checkpoint. See the PR for final identities and CI evidence.

- Group identical CSP reports per batch, preserve enforcement mode and normalize both encodings. No policy changes. A mobile guest must have a fresh matching session before logging time. Storage refusal, session reissue, replay, reload and account switches have regressions.
- Keep healthy 60-second batches. During 70 visible seconds the audit observed 11 writes under persistent 404, 429 or 503 and one healthy write. The new fake-clock cases each issue one. Back off rejected activity requests, respect Retry-After and never replay an ambiguous additive increment. An unconfirmed batch can be missing from activity statistics. Reading progress is separate.
- One authenticated anchored create now makes two serial Supabase data calls (overlap and insert), down from three. Verified the production guard_highlight_write metadata read-only. Its serialized per-account and title limit remains 50. The complete Reader cache takes the authoritative receipt, saving one immediate GET, and revalidates on return. Lists with filters retain server ordering. No migrations.
- Retain explicit Save and the original five-second editor assertion. Check one persisted match, a single create, no PATCH, and retained text on uncertainty. The authenticated browser attachment includes timings and a server-generated request ID. Monitor highlight_write for errors and saves at or above 1,000 ms. Compare status counts, p50/p95 request durations and request volumes under comparable traffic. Never compute population percentiles from slow-only logs. Inspect directive, blocked origin, disposition and occurrences for CSP and the invalid_visitor_token count after release. These deterministic request counts do not establish production CPU or latency savings.

TypeScript, lint, capacity (34), whitespace and 3,293 local Vitest cases passed, 328 skipped. Separate listener run passed 29 and failed three due to listen EPERM on this workstation. Reused local dependencies. Verify clean CI including both listener files, database admission and responsive tests. Run the three signed-in journeys with disposable services, verify the guest reload, CSP endpoint and anchored replay, and record cleanup and outcomes in the PR. AI prompts, models, retrieval and indexing are unchanged. No paid resources or production release authorized for this change. The #459 exception expired with that release.

## 2026-12-27 | Phase 2 reading progress and audio

Worktree `netflux-phase2-reading` on `codex/phase2-reading-integrity`. Baseline main `f844130f` (#458). The local checkout at `6f69d012` has the identical tree `37adc78c`. Publish the reviewed tree with the actual main commit as parent. Direct Git DNS is unavailable.

The Reader merges pending section edits over a late library read and keeps Finish and Undo scoped to this visit. Display buffered, device-only, pending, confirmed and failed changes separately. Browse filters out position-only rows before selecting three candidates. Audio completion requires playback across a section boundary. Collapse and Finish suspend Follow, including during buffering. Stale receipts reconcile through the library and unbased offline edits require review. No database, provider, AI request or production changes.

Reproduced the 3/3 to 1/3 regression with the real provider and accordion. Tests cover one write, acknowledgement and reload, partial changes, Undo, reset, storage refusal, seeks, restored playback, rounded and omitted narration, explicit Follow, Browse eligibility, reconnect and concurrent sessions. Reviewed the Reader source pin separately from unchanged historical AI evidence.

TypeScript, lint, the 34 capacity checks and whitespace checks passed. Vitest passed 3,256 cases with 328 skipped and zero failed. Excluded the two local listener suites (start-supabase-ci and launch-validation-scripts) in the restricted workstation. Reused the existing dependency installation. Check the clean-install CI matrix and run the three signed-in journeys with disposable services before release. Record results on the PR. The prior production exception applied only to #458.

## 2026-12-27 | Phase 1 shared-browser account isolation

Worktree `netflux-phase1-isolation` on `codex/phase1-account-isolation`. Baseline `e05b4e11` (#457). The local clone uses the identical source tree `320ecea3` at `81ca1176`. Publish the verified tree through GitHub with the actual main commit as parent because direct Git DNS was unavailable.

Isolated edited reflection drafts, optimistic highlight caches, destructive confirmations, server-rendered profile and Notes content, audio positions, activity batches, guest progress and recent searches. Login handoff requires the explicit guest reflection action. Guest playback stays on the browser. The existing Add browser progress action imports completed sections. No database migration, AI behaviour change or production operation.

Local TypeScript, lint, capacity harness (34) and whitespace checks passed. The broad Vitest run passed 3,202 cases and skipped 328. Four suites had 14 failures from missing identity fixtures and the source review map. Reviewed the Reader and both routes against the original evidence, left historical evidence unchanged and reran all four suites plus the new API tests (22 passed). The two script suites requiring local listening sockets were excluded. No live providers or paid resources used.

PR #458 initially matched all 36 local files at `9a6303fe`. Scope and Security Gates passed. The CI unit step failed on keyboard focus in NotesDrawer. A local regression test reproduced the initial animation frame overriding a later focus choice. Preserve an intentional focus move within the overlay. The workstation disconnected before follow-up local results could be collected. Apply the same change on GitHub and verify the new head in CI.

Follow-up on `86c4125b` in `netflux-phase1-isolation`. The local source tree matched `e8f1146d`. Recovered all 291 passing focused tests. PR scope, security, 2,951 CI unit tests, build and all 18 compiled browser cases passed. The [responsive report](https://github.com/Jseow008/ThePlayBook/actions/runs/51995870467) had 330 first-pass successes, four retry passes, 92 skips and 18 failures. All failures were the missing server-rendered UTC time on Notes across six viewports and three time zones.

Keep authenticated server Notes hidden and inert until browser verification. Filter placeholder rows by the server owner without seeding anonymous query data. Local tests reproduced the missing markup and early-auth hydration mismatch before the fixes. TypeScript, targeted lint, 338 focused tests and 11 timestamp and account checks per time zone passed in UTC, Singapore and Los Angeles. The original browser assertions remain intact.

Next, inspect the replacement CI report on PR #458, especially the 18 timestamp cases. The workstation cannot reach the Docker socket. The signed-in release journeys and applicable hosted verification remain open. No approval to promote or purchase resources. The #457 exception ended with that release.

## 2026-12-24 | Phase 7.4 mobile Reader review

Local worktree `netflux-reader-74`, branch `codex/reader-audio-interactions`, implementation `e9dcb184` based on `18bb83dd`. No push, PR, production writes, deployment or live AI calls. The separate saved-passage worktree is unchanged.

Selecting prose, activating a highlight or opening a saved passage during narration suspends automatic navigation. Audio and listening progress continue. Follow returns to the current section. Dragging into the player keeps the range in the article. Four passage actions appear above compact playback controls. The note and Ask AI editors use the available viewport height. The first tap now survives browser scroll anchoring when Follow appears.

The local comparison contains 45 pairs in Netflux-Phase-7.4-Mobile.html and a summary in Netflux-Phase-7.4-Mobile.jpg. Verified all five interactions at 320 × 568, 360 × 800, 375 × 667, 390 × 844, 412 × 915, 430 × 932, 667 × 375, 844 × 390 and 932 × 430, plus a desktop selection check at 1440 × 900. A local test note survived reload and reopened on the original sentence. Fully completed articles still restart at the beginning. The test used local account fixtures, a silent timed track and simulated keyboard space. A disconnect interrupted the baseline captures. After reconnecting, verified the source files and completed the remaining eight pairs.

Local results were 3,218 tests passed, 328 skipped and zero failed. TypeScript, targeted ESLint and whitespace checks passed. Initial source review checks flagged ReaderView and AuthorChat. Reviewed the two changes and updated their pinned digests. Historical evidence, AI prompts and providers are unchanged. Dependencies came from the existing linked installation, including parse5 7.3.0 instead of the locked 8.1.1.

The two authenticated browser specifications list 30 cases, including selection across the player edge and a playback boundary, saving a note and opening its passage. Docker socket access was denied, so the disposable database tests have not run here. Verify physical touch selection, native keyboards and screen reader behaviour separately.

Next, wait for visual approval before publishing to GitHub. Then check scope against updated main and run clean-install CI with disposable local Supabase. Confirm the signed-in responsive cases actually run and complete the required P1 release checks. Keep live AI verification deferred to the consolidated review.

## 2026-12-22 | Phase 7.1 to 7.3 production verification

Verified production main 04056af3 on www.netflux.blog. In signed-in Chrome, Requests cleared the navigation, all five Notes filters worked, and More supported arrow keys and Escape. Matching passages opened with a 44px Back to notes action in the mobile header and desktop margin. The desktop shortcut expired after about eight seconds. Partial and completed reading progress survived reload. Checked draft validation and cleared the test draft. No production note or highlight was created. Changed or ambiguous excerpts can fail exact passage lookup. Keep the saved text and avoid guessing a new position.

Two live issues remain. A long title clipped Preview Takeaways inside the 320 × 568 feed even when the button cleared the navigation. Ask These Notes retained a 9.6px, 60% opacity footer. Local worktree netflux-phase7-postcheck, branch codex/phase7-postcheck, commit 51f557e4 adjusts compact cover size and spacing, limits short portrait titles to three lines and uses the Library disclaimer style in Notes. No production changes.

Local verification passed 448 tests in 18 files, TypeScript, targeted ESLint and whitespace checks. The linked local dependencies include parse5 7.3.0. Production uses 8.1.1. Standalone Chromium could not register its Mach port, so the new Playwright case still needs CI. The in-app browser verified five Focus fixtures at twelve sizes, the missing-cover case at 320 × 568 and the Notes disclaimer at five sizes. A synthetic highlight and note survived a page reload and opened the original passage with an in-memory API. This does not test production writes, live indexing, physical devices or screen readers.

Next, run the corrective branch through clean-install CI and browser checks before a separately approved release. Preserve the deferred live provider check for the consolidated review.

## 2026-12-21 | Phase 7.1 to 7.3 local visual review

Worktree netflux-phase7, branch codex/phase7-responsive-review, based on main 130697fc. Local changes cover short-screen Focus and Requests, narrow Notes filters and passage actions, Ask helper text, Reader return placement, target sizes, accessible names and six duplicate main landmarks. The prior Sign In measurement described the visible element. Small screens already had a 44 px pseudo-element, and the control now has a 44 px layout box.

Type checking, lint on changed TSX files and git diff --check passed. Vitest recorded 3,211 passes and 328 skips in 339 files. Standalone Chromium could not register a Mach port. The in-app browser used an isolated local copy with sample data for 60 paired comparisons across ten screen sizes from 320 × 568 to 1920 × 1080. Replaced loading and transition frames and verified no page-width overflow in the updated captures. Confirmed tab order, More menu Escape and deletion reset, and passage return with both Notes placements. The landscape form now fits at 844 × 390. Captures and the offline review remain outside the repository.

Next step is design acceptance before preparing a release candidate. Physical device, assistive technology, signed-in P1 journeys and live AI checks remain outside this local review. No provider, database, GitHub or production changes.

## 2026-12-15 | Landing introduction v6

/tmp/netflux-home-20261212 on codex/landing-film-v6 from #439. Original 59-second v6 MP4 with retimed optional captions and existing lightweight poster. Verified byte identity, full audio and video decode, typecheck and two hero tests. Next step is required PR checks and squash auto-merge.

## 2026-12-14 | Responsive landing reader

Local /tmp/netflux-home-20261212 on codex/landing-device-fit from 6af5ff73. Stacked tablet hero, section dropdown, increased reader height, conditional scroll fade, per-visit Aa settings, compact landscape preview and small phone spacing. 65 landing tests, typecheck and targeted lint passed. Checked reader widths at 11 viewport sizes, keyboard scroll end at 320px and preview at 844 × 390. No physical-device testing. Updated to main 56782bc5 after #433 and repeated all 65 landing tests, typecheck and targeted lint successfully. Ready for PR validation and production rollout.

## 2026-12-14 | Landing release candidate

/tmp/netflux-home-20261212 on codex/interactive-landing-journey at b8ed2c8c. Removed the redundant header link. Browse and Sign In remain. Includes the hero, introduction, catalogue, inline reader, directories, closing invitation and preview cue. Reader preference persistence remains a proposal. Typecheck, changed-file ESLint and 115 focused tests passed. Next step is PR validation and production rollout. Use the GitHub connector for PR operations because local gh authentication failed.

## 2026-12-14 | Catalogue preview cue timing

The first card now cues up to three times at five-second intervals. Hover, focus and loss of visibility pause the cue. Catalogue interaction stops it. Verified timing on desktop and mobile locally. Typecheck, targeted lint and 65 landing tests passed. No deployment.

## 2026-12-14 | One-time catalogue cue

Replaced the instruction with a 3-second first-card preview cue. Catalogue interaction and reduced motion suppress it. Verified desktop, phone, return navigation and stationary cursor behaviour locally. No deployment.

## 2026-12-14 | Catalogue preview guidance

Added a browse-only instruction with a desktop card preview cue. Checked at 1440px and 390px and verified keyboard navigation through Preview, Read and back. 22 focused tests passed, plus typecheck and targeted ESLint. Local only.

## 2026-12-14 | Closing invitation

Added the approved two-line invitation above the existing registration link locally. Verified at 1440, 390 and 320px and checked the production-mode render without sample testimonials. No deployment.

## 2026-12-14 | Channel and author placement

Moved both directories after the product demo and before the closing CTA. No component redesign. Verified 1440px and 390px page order, demo anchors and mobile channel results. 60 landing tests passed, plus typecheck and targeted ESLint. Local only.

## 2026-12-14 | Intro completion actions

Local only. Ready to explore? offers Try it yourself, Explore the library and Replay video. Verified desktop and mobile layouts, navigation to Section 2 and disabled English captions on initial playback and replay. 15 focused tests, typecheck and targeted ESLint passed.

## 2026-12-14 | Preview takeaway sizing

Local only. Preview cards use 16px serif text, 1.45 line height, 12px desktop and 10px mobile padding, 24 × 26px badges and 8px spacing. The first two Bartlett and Yousef takeaways fit at 1440px and 1600px. Verified scrolling layout at 1280px and 390px and expansion to nine on mobile.

## 2026-12-14 | Shared Preview and Reader metadata

Section 2 now displays format and category above reading time, section count and available audio. Narrow layouts place the second row beneath the cover. Checked the podcast on desktop and mobile. 94 focused tests passed. Takeaway styling pending discussion. Local only.

## 2026-12-14 | Local Section 2 reader refinements

Removed format override, reused catalogue metadata, aligned section numbers and separated the section list with a divider. Checked We Will Not Bow on desktop and mobile. 94 focused tests passed. Local only.

## 2026-12-14 | Section 2 implemented locally

Approved Browse, Preview and Read flow in /tmp/netflux-home-20261212 on codex/hero-demo-handoff. Preserve the rolling count, filters, carousel, channels and authors. Hero demo actions lead to the shelf. Public summary data loads on selection. Reader position stays in memory. No push or deployment. Keep #431 closed until requested.

Typecheck, targeted ESLint and 122 focused tests passed. Reviewed desktop and phone layouts, section selection, playback and return navigation locally. Automated browser suite remains unrun.

## 2026-12-14 | Section 2 discussion first

/tmp/netflux-home-20261212 codex/hero-demo-handoff 12950a88. Local only. Partial Section 2 exploration saved separately in git stash named Section 2 exploratory changes pending discussion. All five titles verified with audio. Discuss options and wait for explicit implementation approval before further edits. #431 remains closed.

## 2026-12-14 | Local work only

User requests local changes only until explicit release instructions. #431 closed unmerged, verified. Previously pushed branch retained. Continue locally in /tmp/netflux-home-20261212 on codex/hero-demo-handoff at 12950a88. Do not push, open or reopen PRs, enable auto-merge or deploy until requested.

## 2026-12-14 | Hero demo navigation

/tmp/netflux-home-20261212 codex/hero-demo-handoff 12950a88 over main 470a3d1b (#430 merged). PR #431 updated copy, Try it yourself and replay/demo end screen. 56 tests, targeted lint, typecheck, diff check and desktop/mobile browser verification passed. Scope, Security Validation and Catalog Search Evidence passed. Auto-merge enabled. CI 49218459171 still running. Verify merge and deployment when requested.

## 2026-12-14 | PR #430 demo E2E repair

/tmp/netflux-home-20261212 codex/landing-appearance head dbc86fba. Previous CI failed on retired Reflections and obsolete Add note step on six layouts. Fixed both tests and added Notes readiness assertion. Local Playwright launch blocked by macOS sandbox. Replayed both journeys at six sizes using in-app browser after hydration. ESLint, typecheck, test discovery, PR scope, Security Validation and Catalog Search Evidence passed. Auto-merge enabled. CI 49154016328 pending. Check merge and production when requested.

## 2026-12-14 | Optional intro captions

/tmp/netflux-home-20261212 codex/landing-appearance, #430 head 2cedf914. Removed default from English track, leaving media untouched. Two hero tests and targeted lint passed. Browser confirmed clean opening and attached English track. Native menu selection could not be independently confirmed. Scope, Security Validation and Catalog Search Evidence passed. Auto-merge enabled, CI still running. Check merge if requested.

## 2026-12-14 | PR #430 landing page and intro v4

/tmp/netflux-home-20261212 on codex/landing-appearance, pushed 628ebcbc and b800bcfa. Updated channel copy and replaced engraving with on-demand 1080p60 v4 video, poster and captions. 171 targeted tests before film, 56 landing tests after, lint and typecheck passed. Local headless launch blocked, in-app browser verified 320–1440px across seven viewports, playback, captions and close. Scope, Security Validation and Catalog Search Evidence passed. Squash auto-merge enabled. Check PR merge after validate completes if requested. Recorded AI citation and separate local search issue unchanged. Sample testimonials dev only.

## 2026-12-14 | Discovery typography

Updated both introductions to two lines at every width with 1.2 line height and 4px less space below. Verified 1280/390/320px and all 56 landing tests passed.

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Option 2, original wording preserved. Verified muted italics and layout at 1280/390/320px, 56 landing tests, typecheck and targeted lint passed. Retest comparison citations before rollout.

## 2026-12-14 | Discovery subsection copy

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Visually hid both headings and aligned the podcast and author descriptions. Both headings remain in the accessibility tree. Verified 1280/390/320px, all 56 landing tests, typecheck and targeted lint passed. Retest comparison citations before rollout.

## 2026-12-13 | Authors in our library

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Shared verified book/podcast query includes title and ID during hourly regeneration. 320 book credits, joint credits preserved. Existing local search returned unavailable on retry, so author buttons open a book dialog directly. Verified Adam Grant to Give and Take, 1280/390/320px layouts, motion, hover, keyboard navigation and pause. 56 landing tests passed, typecheck, targeted lint and diff checks clean. Search failure remains separate. Retest comparison citations before rollout.

## 2026-12-13 | Discovery heading

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. New heading for 200+ summaries. Verified at 1280/390/320px after initial navigation timeout. Lint and typecheck passed. One Undo test timed out initially, all 56 passed with two workers. Author subsection remains a proposal. Retest comparison citations before rollout.

## 2026-12-13 | Demo delete controls

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Shared neutral delete button, divider, red interaction states, native titles and single-step Undo until next mutation or tab switch. 56 landing tests passed, typecheck, targeted lint and diff checks clean. Browser verified highlight sizing at 1280/390/320px, note sizing at 320px, deletion and restoration in both tabs. Keep rollout on hold for citation retest and use only approved testimonials publicly.

## 2026-12-13 | Option 1 testimonial slider

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Removed source strip and closing headline/copy. Six labelled sample cards in development, shared shelf controls and centred login CTA. Verified 1280/390/320px, next button and keyboard return. 54 landing tests, targeted lint, typecheck and diff checks passed. Isolated production-mode render with mocked imports returned only registration link. Add approved quotes to published in LandingFooter.tsx before showing testimonials publicly. Rollout still held for AI citation retest.

## 2026-12-13 | Closing section

Local /tmp/netflux-home-20261212 on codex/landing-appearance over 32e0b4dd, uncommitted. Centred registration CTA, five muted sample library credits, responsive footer. 54 landing tests passed, typecheck, targeted lint and diff checks clean. Checked at 1280, 390 and 320px. Adjusted the narrow layout and verified 320px again. Recorded answers unchanged. Hold rollout until comparison citations are fixed and retested.

## 2026-12-13 | Author card and question headings

Local codex/landing-appearance over 32e0b4dd. Shared the reader cover with the author header and removed the introductory question label in both modes. Kept the follow-up label. All 54 landing tests, typecheck and targeted lint passed. Verified loaded image and no horizontal overflow at 1280, 390 and 320px. Hold rollout pending citation fix.

## 2026-12-13 | Author demo copy

Local codex/landing-appearance over 32e0b4dd. Consolidated the two author labels into “AI persona demo.” in the header. All 29 positioning tests passed. Heading and robot icon unchanged pending design decision. Hold further rollout for citation fix.

## 2026-12-13 | Ask My Library retry after #429

Local /tmp/netflux-home-20261212 on codex/landing-appearance fast-forwarded to 32e0b4dd after user confirmed backend readiness. GitHub SSH DNS failed, fetched the merged revision from the local Lifebook repository. Preserved uncommitted UI work and integrated its tests with the four updated captures. No edits to backend or captured answers. 382 tests passed, typecheck and targeted lint clean. Opened all 11 citation entries in component tests. Five passage references matched the original segment snapshot and six personal references matched sample notes and reflections. The comparison includes a secondary habit-stacking citation of limited relevance. Hosted synthetic evidence in #429 reports 43 cases and 60 citations. Fresh model calls blocked by DNS for both provider hosts. Next perform a live rerun in a network-enabled environment. No deployment.

## 2026-12-13 | Ask AI sample covers

Local only on codex/landing-appearance over 8090a752 in /tmp/netflux-home-20261212. Replaced decorative cards with Deep Work and The Psychology of Money behind Atomic Habits using one existing public query. Verified all three images at 1280, 390 and 320px including the narrow restart state. 51 landing tests, typecheck and targeted lint passed. No deployment. Keep recordings unchanged pending explicit user confirmation of backend completion.

## 2026-12-13 | Ask AI landing interface

Local worktree /tmp/netflux-home-20261212 on codex/landing-appearance over 8090a752, uncommitted. Keep recordings unchanged until the user explicitly confirms AI backend improvements are complete. Three starting questions per mode, fourth offered after one answer. Library guide, cover stack, expandable sources and scroll positioning updated. All eight prompt/reply pairs, citations and backend unchanged against HEAD. 51 landing tests, targeted lint and typecheck passed. Verified desktop, 390px and 320px simulated layouts and citation return. Short screens initially clipped the third prompt. Tightened spacing and verified full library choices at 320px and wrapped author chapter at 390px. Next review local UI, no deployment.

## 2026-12-13 | Three landing tabs and Ask My Library review

Local only in /tmp/netflux-home-20261212 on codex/landing-appearance over 8090a752. Removed the standalone Reflections demo and retained sample reflections in Ask AI and full reader support. Verified tabs at 1280, 390 and 320px. 377 suite tests and one temporary capture/intent probe passed. Typecheck and targeted lint clean after removing unused imports. The 22 citations matched the saved route captures. Notes mixed fields, reflection advice was extracts only and Clear/Housel returned no sources. Current comparison detection misses “agree on”. No hosted user or fresh model call, local provider keys absent. Next test separate author matching, note-specific scope and evidence-based analysis on the same prompts before recapturing. No backend edits or deployment.

## 2026-12-13 | Landing Reflections

Local only in /tmp/netflux-home-20261212 on codex/landing-appearance over 8090a752. Grouped editor actions and replaced temporary save feedback with one persistent message tied to the saved reflection. All 52 landing tests passed, typecheck and targeted lint clean. Standalone Chromium launch blocked by macOS. Verified action spacing at 1280 and 320px and save confirmation in the in-app browser. Next review whether to keep a dedicated homepage tab. No deployment.

## 2026-12-13 | Landing Notes popover

Local only. Replaced the shrinking note editor with an anchored desktop popover and mobile sheet. Blue text identifies the selection. Removed the repeated quote and moved session feedback below the passage until the last note is removed. Mobile testing found overlap when reopening the final sentence. Adjusted passage scrolling and visually hid the chapter heading in Notes on short phones. Verified desktop pointer use and 390px and 320px simulated layouts. All 78 focused tests, type checking and lint passed. Next check native keyboards and long selections on physical phones.

## 2026-12-13 | Landing Notes and Reflections tutorials

Local only on codex/landing-appearance. Both demos start blank and share the Highlights visibility timer and dismissible hints. Notes opens directly on a sentence and retains Add note for selected words. Reflections offers an optional example. Fixed a missing effect dependency and an editor scrollbar that obscured Save. All 77 focused tests, typecheck and lint passed. Checked 1280px desktop and simulated 390px and 320px widths, including save, revisit, independent dismissal and confirmation expiry. Next review native touch selection and the on-screen keyboard on a phone.

## 2026-12-13 | Landing demo appearance and Highlights tutorial

Local worktree `/tmp/netflux-home-20261212`, branch `codex/landing-appearance`, uncommitted over `8090a752`. Extracted the reader appearance UI from its persistent settings wrapper. The landing page uses in-memory settings across Highlights, Notes and Reflections, with theme only in chat. The reader and preview still use their existing store. Defaults are dark, serif, small (16px) and default spacing.

The initial highlight test included the new Aa button in the sentence count. Scoped it to the passage. All 69 focused tests passed, along with type checking and lint. Adjusted panel padding and mobile note editing after browser review. Confirmed the full default passage fits at 1280px, the following section stays in place across tabs, and large text note editing fits at 390px and 320px. The Highlights tab now guides sentence and phrase selection, editing and colour choice. The prompt has a dedicated area below the passage on desktop and above it on mobile. The opening prompt and two gold sweeps start at 50% panel visibility. Dropping below half before completion resets the five-second countdown. Interaction cancels the introduction. A swipe into view still allows it to start. Reduced motion uses a static underline. Closing or completing the guide keeps it dismissed across tab switches for this page visit. Other tabs retain their own guidance.

Keyboard opening focuses the selected swatch and explicit closing restores the sentence. Opening actions reveals only the missing portion of the controls after layout. Corrected a duplicate hook in Notes and a desktop scroll timing issue found during retesting. Verified keyboard return, no text overlap and fixed panel size on localhost at 1280, 390 and 320px. Verified single-word selection and the Notes view on desktop. Rechecked 1280×720 and 390×844 browser viewports for two sweeps, fade, five-second transition and cancellation. Verified at 320×568 that 36% visibility waits until further scrolling. Touch swipe and tap events were simulated in component tests. On short screens the hint can scroll behind the fixed header when the top of the demo scrolls away. Removed the preset phrase from Highlights only. Verified at 1280px and simulated 390px that all seven sentences start unmarked, only the first sentence animates, and activating it creates the first highlight. Verified automatic clearing on desktop and keyboard palette opening at mobile width. All 75 focused tests, typecheck and lint passed. No blockers. Next review the local Highlights demo with the owner before extending it to other tabs or publishing.

## 2026-12-13 | Guest landing page

Local review update on `codex/landing-editorial-demo` in `/tmp/netflux-home-20261212`,
uncommitted over `719cabc4`. The approved two-line hero and supporting copy fit at 320, 390, 768, 1280 and 1440 px. Original source length is unverified. The outlined demo button and motion-aware native scrolling are in place. Both links reached the demo below the sticky header, and the buttons aligned at 13 widths from 320 to 1440 px. The approved desktop hero button gap is now 16px. Mobile spacing is unchanged. Await approval before further refinements. The page includes
a responsive shelf using the shared guest ContentCard with NEW hidden on this page only. Five cards fit from 1200px, four from 951px and three from 741px, with a swipeable row below. Local checks at 320–1920px covered category filters and carousel navigation. The full-height hero trial moves The Singapore Story back into the library. The down arrow links to the library or falls back to the demo. Native scrolling gradually fades the illustration in browsers supporting scroll timelines. Later sections reveal once with reduced motion preferences respected. The Discover heading uses the catalogue total. Only the counts are gold. Verified “14 added in the last 7 days” on desktop and mobile. The hourly landing render runs an extra parallel head-only count over seven days. Recently Added fetches up to 16 verified, undeleted titles for the same rolling period on demand. An initial unbounded sort returned two older cards. Restricting the endpoint to the seven-day period gave 14 new summaries and 14 cards in both mobile and desktop tests. Production latency is unmeasured. The dark four-feature demonstration replaces the beige worksheet and speech controls. The hero remains unchanged.
Landing covers now use a charcoal shimmer and a 250ms fade, with static reduced-motion and fallback states. Verified the pending and loaded shelf on localhost and checked mobile sizing.
The Channels we follow section uses seven configured hosts from the supplied list. Channel buttons use muted right chevrons that turn gold on hover or keyboard focus. Channel counts are omitted. Five channels with verified credits use supplied 168px WebP covers displayed at 56px, including the standard Huberman Lab cover. Verified all five on desktop and expanded mobile. Channels without supplied artwork retain fallback patterns. All five episode dialogs, pagination and mobile navigation were checked on localhost. Direct tracker integration remains a separate decision. No database or hosted code changes.
Section 3 uses the first two paragraphs of Atomic Habits Deep segment 01, the verified cover and a local example. Highlights and Notes share the same excerpt renderer and reader selection helpers. Highlights keeps yellow as the default with five colours available afterward. Notes replaces search with independent blue annotations, editing, deletion and overlap protection. Reflections uses the reader prompt, a 1,000 character counter and visit-only save, edit and delete. Ask AI opens Ask My Library by default. Ask the Author remains available with a separate conversation. Each mode has four prompts, simulated streaming and independent restart. View sample library shows one expanded title at a time. Back and Escape preserve the conversation. Demo edits stay local to the visit and do not affect replies.

Ask My Library now replays the four results captured with the local production chat route matching main at `037b9f9f`. The capture used live AI providers against an isolated in-memory index of 56 summary segments and 15 sample highlights, notes and reflections for four books and a podcast. Authentication, database access and usage tracking were simulated. No hosted account or database changes. The browser uses only resolved text and local source references, with no visitor AI calls. Ask the Author is unchanged.

Three replies returned extracts with 7, 11 and 4 citations respectively. The Clear and Housel question returned insufficient evidence with no citations. Verified the ordered text and citation contents against the captures. Checked desktop playback, 390px passage navigation, no horizontal overflow and the no-evidence state on localhost. Long extracts keep the start of the answer visible. Next decide whether to revise the comparison prompt and recapture before release. Recheck the captures if the sample data or retrieval logic changes.
Summaries and podcasts share one discovery section and scroll reveal. Verified a 56px desktop gap and a single-line podcast heading from 320 to 1440px. Option A uses three columns from 1100px, two from 741px and one below. Show all channels appears above six entries on desktop or four on smaller screens. Checked the five-channel grid at 1280, 768, 390 and 320px including expansion, the fifth episode dialog and collapse.
All 97 focused landing, image, shared card, route and API tests passed, along with
type checking, lint and the whitespace check. The guest page at
`http://localhost:3000/` was checked at widths from 320 to 1920 px, including
filters, shelf controls and the interactive panel. Disk space
was restored during editing. No current blocker. The production build and
hosted checks below concern the earlier version. Next, review this local
preview with the owner and collect refinements. Leave the PR and deployment
untouched pending their instruction.

### Earlier implementation

Branch `codex/landing-editorial-demo`, isolated worktree `/tmp/netflux-home-20261212`
from `037b9f9f`, local implementation `ad304c70`. The guest route now uses
the literary concept plus a local, attributed demo. Intro playback is ready
for a film with captions and poster. No film is configured. No schema, query,
auth, shared card, or destination changes. The same 16-title sample produced
48 to 16 preview links and 1,060 to 213 elements in the component render.
These are static markup comparisons, not field performance.

Baseline landing tests passed (23). The candidate passed 40 focused checks,
34 capacity harness tests, lint, type checking, and the offline Webpack
production build with cached fonts, Sharp traces and critical CSS. Default
Turbopack could not open its local port or fetch fonts. The broader unit run
had 2,874 passes, 326 skips, and three blocked socket tests in the deployment
and Supabase scripts. Local browser processes could not start. GitHub's API
integration denied branch and blob writes, so the branch was created in
GitHub's web UI. Verify the complete remote file list and rely on hosted
validation for the default build and live browser checks before release.
Confirm the final media separately if an introduction is to be displayed.

## 2026-11-20 — Align Browse mobile navigation (issue 6)

Branch `codex/browse-mobile-nav-alignment`, worktree `/tmp/netflux-browse-nav`, base `3afd49bf`. Browse now inherits the standard route policy. At 390 × 844, Chrome measured identical 56 px headers, 80 × 24 px logos, button positions and 72 px bottom bars across signed-in Browse, Search and Notes, and across guest Browse and Search. With a simulated 34 px bottom inset the last Browse control cleared the bar by 32 px. Measurements waited for the account control to finish loading. The disposable member was deleted. All 58 focused tests and the route shell documentation check passed. Next step is gated PR merge.

## 2026-11-20 — Catalog search scope and passage navigation

Branch `codex/catalog-passage-scope` in `/tmp/netflux-passage` starts at PR #401 commit `0ea629c7`. Title and author search is the default. The opt-in also searches reader sections and the Big Idea. Passage cards carry a public reader destination, independently of saved highlights. On disposable local Supabase, Chrome at 390 and 1440 px verified both scope settings, normal title and author links, browser Back, and scrolling to and temporarily highlighting the correct phrase across inline formatting. A first runtime benchmark exceeded the author-search latency limit. An indexed name search passed the subsequent 110,000-document benchmark. The production dry-run listed only `20261120010000_catalog_search_scope.sql`. Before release, record the hosted rehearsal or explicit exception, apply the reviewed migration, then merge and verify production.

## 2026-11-20 — Search cards open the reader

Branch `codex/search-reader-cards` in `/tmp/netflux-search-reader`, base `092908c6`. The Search catalog grid uses direct reader links and drops the separate Listen link. At 390 and 1440 px, verified 20 reader card links for “God” and opened Knowing God. All 86 focused tests passed. Search scope and passage targeting await design review. Next step is the gated PR merge.

## 2026-11-19 — Search, request prefill and accessible controls

Branch `codex/search-handoffs-and-accessibility` in `/tmp/netflux-p2-approved` starts at `3e15d1b1`. This batch covers P2 issues 4, 7, 8 (Book and Video prefill), and 9. Passage linking, Browse navigation density, and additional request formats remain deferred.

Local Chrome against the public catalog showed the first highlight inside all 20 “God” snippets at 320, 390, 768, and 1440 px. From a filtered second page, opening Notes then choosing Back restored the URL and first result. With a member session the same login URL continued to Notes. All four format handoffs preserved the title, and only Book and Video filled Format. Keyboard activation of the named sidebar logo opened Browse. The named mobile Save control persisted a display-name edit across reload. The disposable member was removed and its profile cleanup verified. The first local catalog attempt needed a development cursor-signing secret. TypeScript, lint and policy checks, and 83 focused component tests passed. Submit the verified branch through the required PR checks.

## 2026-11-19 — Notes test response-phase timing correction

Branch `codex/notes-test-timing`, worktree `/Users/j/.codex/workspaces/netflux-notes-test-timing`, fresh main `d14004d9`. User authorized test-only timing fix, existing limits and website unchanged; no waiting for running CI. Prior one-run diagnostic44336760019 reproduced read dispatch29.221s into an observer deadline armed before navigation; library budget was nearly exhausted before request start. Temporary diagnostic branch was removed, no fix there.

Notes E2E now installs passive response captures before navigation, buffers any early creation/library responses, then awaits navigation, creation and library phases sequentially. Each30s response timer starts only when its phase is awaited;60s whole-test cap and15s answer assertion remain identical. Failed HTTP responses still fail existing assertions, missing responses still time out, and listeners/timers are removed on match/timeout/disposal/page close. Both captures disposed in finally. Existing account sign-out/delete, single-request/context/draft checks and trace-off privacy retained. No application/website, worker/config, workflow, Browser or Search changes; no new retries/sleeps, packages, production/database or paid-resource writes.

Local28tests passed, zero skips: five fake-timer regressions for early buffered responses, reproduced late library chronology, exact30s missing-response limit, explicit disposal and page-close cleanup plus23unchanged helper/workflow checks. Full lint/policy checks and typecheck passed. All6Notes viewport cases discoverable; classifier requires full responsive CI. No local database/browser integration claimed (Docker previously unresponsive); hosted CI is still required for all6actual journeys. Unit coverage does not prove hosted cold-start performance or historical#387 cause. Local logs `/tmp/netflux-notes-timing-{tests,lint,types,list}.log`. Initial repository read ran before worktree creation finished, then resumed after creation; no files changed by that setup error.

Exact next action: inspect intended four-file/one-commit scope, publish ready PR and verify GitHub list, enable protected squash auto-merge after PR scope passes. Required validate/Security Validation must pass; stop/report while running. No product deployment or hosted database rehearsal needed for test-only changes. Existing phone/Safari/skipped coverage remains outside verification. One agent, no delegation or model calls.

## 2026-11-18 — isolated Notes CI snapshot setup and timeout correction

Branch `codex/notes-ci-snapshot-setup`, worktree `/Users/j/.codex/workspaces/netflux-notes-ci-setup`, fresh main `d4829576`. User authorized fixing Notes CI setup/timeout only; Search/Browse remain untouched. Existing CI failure evidence identified missing SNAPSHOT_WORKER_DATABASE_URL, toast-handler interception and23s dev navigation consuming the30s whole-test budget.

CI now configures a random job-local password for existing restricted netflux_snapshot_worker on its disposable loopback database, verifies actual connected identity has no superuser/bypass/inherit privilege, masks secrets and exports only worker URL plus fresh account-data cursor key before Build/E2E. Helper refuses nonloopback database/API URLs and closes clients on success/failure. No privilege grants/schema/production changes. Notes test removes warning-dismissal handler, requires successful real snapshot creation/library read, asserts no Sync unavailable warning, and has60s total for auth/hydration/dev navigation. Existing15s answer assertion, single-request/context/draft checks and trace-off privacy policy unchanged. Existing fixture globally signs out/deletes only its own account; snapshot rows cascade on account deletion. No sleeps/retries added.

Local23focused helper/workflow tests passed, zero skips; typecheck, full lint/policy checks and script syntax passed. Playwright discovers all6Notes viewport cases; classifier selects full/responsive/database required verification. Docker daemon queries timed out locally (bounded6s probe); no local Supabase/browser integration run or claim. Hosted CI must prove worker connection plus six actual Notes journeys; mocks/unit counts do not close it. No Docker/project/account/paid/provider/production resources created, no hosted rehearsal needed for CI/test-only scope. Current CLI2.109.1 status --help/docs and changelog checked; no CLI/package upgrade. Own hung Docker inventory query stopped; no daemon restart or unrelated containers touched.

Exact next action: commit only workflow/helper/Notes E2E/two script-test files/status, inspect independent history and GitHub scope, publish ready PR and enable protected squash auto-merge after PR scope. Require fresh validate/Security Validation; stop/report if running per user instruction. No production deployment needed for CI-only fix. Physical devices/Safari/skipped coverage remains unverified. One agent, no delegation/model generation; no pending scope decision.

## 2026-11-18 — Search recent-search focus race fix

Independent branch `codex/search-focus-race`, worktree `/Users/j/.codex/workspaces/netflux-search-focus-race`, fresh main `f625a578` (#384). User authorized Search focus race/regression only, required CI/security before merging and no waiting on running checks. Notes CI setup and Browse navigation investigation explicitly excluded. Added an owned blur timer, cancellation on refocus/repeated blur and unmount cleanup. Kept200ms genuine-blur delay, search/debounce/history/analytics/filter behavior, labels and styling unchanged.

New regression fails against unchanged source (recent button absent250ms after immediate native Clear/refocus,13other tests pass). Fixed candidate passes14SearchInput tests, zero skips. Added a second check retaining the genuine-blur200ms dismissal. Full lint/policy checks, types and production build/Sharp seven-route traces/critical CSS passed. Actual component browser harness passed pointer focus/recent selection/type preservation and outside-blur dismissal at1440/390/844px; router/history controlled, no app/backend/native-device or production claims. Harness/JSON `/tmp/netflux-search-focus-browser-20261118.{cjs,json}`; before/after/type/lint/build logs `/tmp/netflux-search-focus-*.log`. First test authoring used an unsupported Testing Library `exact` option; corrected before final types/build. Initial browser bundler lookup found no esbuild in current dependencies; used the installed Rolldown without package changes. No full CI rerun, paid provider, database/account or production write.

Exact next action: inspect intended three-file/one-commit scope, push ready PR and verify GitHub file list; enable protected squash auto-merge after PR scope passes. Required fresh validate/Security Validation must pass; report without waiting on hosted checks. Existing phone/Safari/skipped coverage limits remain; original historical Search CI attribution is supported, not directly traced. One agent, no delegation/model generation; no pending scope decision.

## 2026-11-16 — PR #380 refresh after #381 merge

User authorized refreshing #380 and merging both only after required gates, without waiting on running checks. #381 passed required CI/security and merged as `e2bd4e4fd9a092eeef32f19fb304b9cb0c1809cc` at2026-11-16T14:28:11Z. #380's original required checks passed but strict branch freshness held it behind #379/#381. Merged current main into `codex/link-preview-charcoal-credits`; only docs/STATUS.md conflicted, both task entries preserved. No application conflict or scope expansion. Current main's removed schedule and omitted content siteName remain intact; no workflow restoration/backlog/production writes. Earlier local checkpoint preserved in Git stash `PR380 local release checkpoint before main refresh`.

Combined integration verification passed: 51 focused tests across eight files, zero skips; typecheck and full lint/policy checks passed. Main-relative scope remains the same nine intended files. All five renderer/share source files and both #380 test files exactly match the previously verified candidate. Exact next action: push the refresh and leave protected squash auto-merge enabled. Fresh required CI/security must pass on the refreshed candidate; report without waiting. Prior #380 real-cover renders and desktop/narrow shared-menu evidence remain applicable because their source inputs are unchanged; #381 metadata acceptance reruns on the integration candidate. Production deployment is not yet verified and no deployed claim is made.

## 2026-11-16 — charcoal link previews and full credits

Independent worktree `/Users/j/.codex/workspaces/netflux-link-preview-charcoal`, branch `codex/link-preview-charcoal-credits`, fresh main `4e43d062` (#378). #379 remains open and only removes the disabled workflow/updates status; no application overlap, no stacking needed. Landscape1200×630 image now uses uniform `#111113` and complete author/guest credits. Title treatment, fonts, cover, metadata/footer and access/rate/cache policy remain unchanged. Shared menu supplies “Preview the summary of …” for Preview/Focus and “Read the summary of …” for Read; exact existing URL/query/anchor and URL-only Copy link remain unchanged.

[Verification record](evidence/link-preview-charcoal-20261116.json): 43 focused tests passed with zero skips, lint/policy checks, typecheck and production build/Sharp seven-route tracing/critical CSS passed. Actual route renders reviewed for the two approved real-cover examples plus synthetic long-credit/missing-cover fallback. Six controlled local browser shared-menu payload checks passed (Preview/Read/Focus at1440/390); no external share or generation. React review found no new hooks, events, fetching or responsive behavior changes. No failed verification attempt. Worker API still `disabled_manually`; workflow untouched, zero production/database/Storage writes, no backlog generation, no paid resources. Storage mutation paths unchanged, so #377 lifecycle evidence remains applicable without another hosted database project.

Limits: browser verification uses actual shared component in local harness, not full-page or recipient-app/OS sharing; physical phones/Safari/cache refresh remain unverified. Required hosted CI/security and their skipped coverage remain pending. Exact next action: inspect intended commit/file scope, push ready PR, verify GitHub file list, enable protected squash auto-merge only after PR scope passes; report pending checks without monitoring. #379 remains independent and untouched. One agent; application-provider token usage/billing unknown (no AI generation requested).

## 2026-11-16 — omit content preview site-name field

Worktree `/Users/j/.codex/workspaces/netflux-link-preview-no-site-name`, branch `codex/link-preview-no-site-name`, from freshly fetched main `ece66d06` (#379). #380 remains open; independent change, no application dependency or stacking. Removed only `siteName` from `buildPublicContentMetadata` for Preview and Read; title, hook/description, image and alt text, Read/Preview URLs, canonical and Twitter metadata unchanged. Global homepage/other-page metadata and branding remain unchanged. Next 16.4.6 installed metadata guide confirms route Open Graph objects replace parent objects, so root siteName is not inherited when omitted here. Shared metadata is viewport-independent.

Verification: eight focused tests across public-content-loader and PublicContentPages passed (zero skips), including both routes retaining exact title/hook/image/URL/Twitter/canonical contracts and omitting siteName. Full lint/policy checks, typecheck and production build (Sharp tracing and critical CSS) passed. No failed local checks. No browser/recipient-app/OS/native-share tests claimed; receiving apps may independently show a domain/site label or cached metadata. Existing external/phone/Safari coverage limits remain. No database/Storage writes, schedule changes, backlog generation or paid resources; #379 already removed the disabled schedule on main.

Next: commit only implementation/test/status, inspect independent history and GitHub file list, open ready PR and enable protected squash auto-merge after PR scope passes. Required CI/security must pass; do not wait for long checks or merge/deployment monitoring. No pending product decision. One agent, no model/provider generation.

# Netflux release and workstream status

## Reader public-data caching — 16 November 2026 (Singapore)

Implemented on `codex/reader-content-cache` in `/Users/j/Desktop/Lifebook-reader-cache`, from freshly fetched main `92d01370`; aligned before publishing to `b393ca90` (#375 Notes index date rendering only, no Reader/cache/dependency/database overlap). Implementation `abdb4e3a7ac1b396b79d158ad02c48bbfe123fb7` is source-equivalent to tested `ca6f6b3a`; all five implementation/test/policy hashes match. Other worktrees and their uncommitted Redis verification artifacts preserved. One agent, no delegation or external provider generation.

Reader data was render-local only: repeated standalone requests made one content query, series Readers made five origin requests. The new60-second public anonymous data cache retains content/segments/artifact templates/reading revision/timestamps/series context, excludes all personal data, and hard-expires on publishing/content/audio/replacement/series changes. Expired requests await the same refresh, including failure; database errors are not cached as404 or missing series context. Added omitted metadata timestamps and updated stale cache policy/tag ownership. UI, controls and personal-state APIs unchanged.

[Candidate-bound verification](evidence/reader-cache-verification-20261116.json): controlled baseline repeated renders263–524ms versus candidate28–39ms; public origin requests1/5→0 on hits. This is local production-build evidence against hosted synthetic data, not live user latency. Lint/types/build, Sharp/CSS, client/bundle checks and221 focused tests plus68 admin mutation tests pass. All14 production smoke checks pass (desktop/mobile). Six actual Reader accountA/B/anonymous browser scenarios verify own notes only, distinct1/2 versus0/2 progress, and no private markers in shared HTML; two viewport checks verify old-title canonical redirects preserve query parameters and deleted content renders unavailable.

Real application freshness checks pass for metadata/timestamps, segments, segment removal/revision, checklist templates, audio, neighbor titles, series title/slug, publish/withdraw/delete and annotated replacement. The first expired externally withdrawn read performs exactly one origin Reader query and returns no old body; the next performs zero Reader queries. An injected expired-read backend failure returns no old body and does not become404; recovery reads new content, then caches it. Next streaming redirect/not-found status200 assertions and an unannotated replacement fixture were harness setup corrections; retained evidence and resumed only affected phases. Baseline HEAD request count corrected from raw records.

Disposable hosted branch `cfevmljkfbhlyoyzwzdu` began with zero users/content, replayed122 migrations, matched14 production schema categories and fresh type contracts, passed six SQL permission checks plus DB-002 proof. Advisors have no new security warnings; extra unused-index INFO reflects synthetic data. Branch deleted/absence confirmed, all owned app/TLS listeners and Redis removed, branch credentials/env/password fixture/TLS key deleted. No production write, migration or configuration change. Five existing moderate dependency findings remain unchanged (no package/lock change), no high/critical.

Release checkpoint: scoped ready PR pending. Publish the implementation and evidence, inspect commits/files locally and on GitHub, enable squash auto-merge after PR scope, then report without waiting for merge/production. Do not start another workstream. Current branch head is the implementation above plus the forthcoming evidence-only commit; no unresolved implementation blocker or pending product decision.

## Notes date hydration fix — 16 November 2026

Authorized by user: implement date-rendering mismatch fix, test desktop/mobile across timezones and deploy after all checks pass; consider running PR374. Fresh managed worktree `/Users/j/.codex/worktrees/b105/Lifebook`, branch `codex/fix-notes-date-rendering`, freshly fetched base `e3c6299b`. Prior opening-fix/investigation worktree and its dirty checkpoint/artifacts are preserved. One agent, no delegation. PR374 is unrelated Redis pooling and already auto-merging after its gates; no stack needed. Include it through current main before final release if it merges; do not modify its branch or gates.

Candidate (uncommitted): three Notes timestamp locations delegate to `NotesTimestamp`; stable explicit UTC formatter for server/first hydration snapshot, then unchanged date-fns reader-local display. Uses stable useSyncExternalStore snapshots, matching existing ContentCard hydration pattern. No warning suppression, inline script, new dependency or timezone stored in data. Layout/typography/copy hierarchy, APIs/auth/storage/schema/query semantics and AI remain unchanged. UI-only fix; no DB-facing application/type/migration or production db push; hosted schema replay does not apply.

Small sample passed41 component checks including real SSR→hydrateRoot node reuse with no recovery, explicit UTC server text, client-only/date-change behavior and missing/invalid fallback. Typecheck and targeted lint passed after fixing a test-only possibly-undefined script-release callback. Full lint running. New loopback-only permanent E2E covers UTC/SG/LA on all six configured screen sizes, creates/deletes only its local user/reflection, holds JS until full server HTML to expose the original mismatch, and checks local date plus normal Ask entry. No emails/chat/model requests or trace capture. Has not yet run; build/browser proof and all release gates pending. Old baseline diagnosis evidence is in prior worktree output and remains valid because its formatter/date seeding code is unchanged upstream.

Next: finish lint, align to main after PR374 if ready, build exact candidate with locked dependencies, test complete Notes page on desktop/mobile across UTC/SG/LA/half-hour/DST boundaries using only disposable private records, preserve failed acquisitions and cleanup. Commit focused application/tests/evidence/checkpoint, verify PR scope/gates, merge and deploy exact production SHA, verify aliases and live timezone cases. No pending product decision or approval.


Publication preparation: local commits rebased onto mergedPR374/main `92d01370` (only STATUS conflict; retained both sections). Final app head `5c5ecaa8`; source hashes unchanged. Both production builds passed, including final combined locked dependencies; final full lint/typecheck and7route Sharp/CSS checks pass.47focused Notes/timestamp tests, plus7timestamp tests each underUTC/LA pass. Playwright discovers18loopback-only cases; CI execution remains required. Candidate full browser matrix14cases (5zones xdesktop/mobile plus2DSTinstants xdesktop/mobile) passed exact local times, zero pageErrors/chatPOST, no overflow and normal Ask entry. DesktopSG Close/reopen/reload passes. Combined build repeated SG desktop/mobile and passed. Raw first failed browser acquisition retained: strict selector saw an inactive UTC tree and active local date, without a render error; DOM evidence confirms hidden node, so active-visible selector is used. First fixture cleanup raced an in-flight snapshot write and logged own-account FK failure; accepted harness now waits for all app API requests to settle before close/delete. Three own accounts/reflections globally signed out/deleted; no existing/public records affected; owned3452server stopped. Test-authoring type callback/trace-scope errors corrected before CI. No chat/model questions were sent; background indexing was not separately metered. Evidence: [date hydration fix](evidence/notes-date-hydration-fix-20261116.json); private raw output folders `output/notes-date-fix-{candidate,combined}-20261116*`. Next: commit intended evidence/status only, inspect sole feature history/five-code-and-test-plus-evidence scope, push/open ready PR and attach; wait every required gate, then exact-SHA production promote and rerun14live cases. No pending decision.


Published checkpoint: ready [PR375](https://github.com/Jseow008/ThePlayBook/pull/375), head `b626973065a0ec4a5029008896aa56f2f0d36c08`, attached to this chat. GitHub file list matches intended6files; no inherited PR374files in diff. PR scope passed. CI `43734902556`/security `43734902887`/preview running. Watch logs `/tmp/notes-date-{ci,security}-watch.log`. All earlier source/app gates complete; this local status-only update stays uncommitted to avoid restarting unchanged CI. Fixture preflight caught an invalid published-status lookup in the new local test (actual seed is verified); corrected to exact existing local seed11111111 before browser execution. Source application unchanged; evidence updates only the E2E hash and preserves the setup error. Initial CI/security runs are superseded by the fixture correction. Next: await new final gates; inspect new18cases actually ran and any flakes/failures before enabling squash auto-merge. Then exact production-SHA build/promote and14live cases using `/tmp/notes-date-fix-browser-active.mjs` with production target JSON. No further permission needed.

Final CI checkpoint: corrected head `db22dd76bd6dbbbee94234c3cfd919ff6539ead3`, CI `43735126862`, security `43735126571`, scope `43735126623` (passed), new preview pending. Initial `43734902556`/`43734902887` were superseded while gates were running; not accepted as final verification. New watches write `/tmp/notes-date-{ci,security}-watch-final.log`. Scope still6intended files, unchanged application hashes. PR body records fixture-status correction. Local checkpoint remains uncommitted. Exact next action: await final gates, inspect actual18newcase outcomes and any failure/retry, then final scope/history check and squash auto-merge with matched head. Release target/harness/pre-authorized production plan unchanged.

Gate progress: final Security Validation and Catalog Search Evidence passed, as did CI lint/typecheck/full unit suite/build. Final browserE2E started2026-11-15T16:31:57Z and is still running. Preview for corrected head is READY. All18newcase execution and any retries must be inspected from completed report; no merge/automerge yet. Final CI watch session55735, final security watch30451 completed0. Exact next action: wait CI43735126862, extract full unit/E2E counts plus each Notes timestamp case (3zones x6projects), inspect any failures/flake. If green, fetch/check current main and PR scope/history again, `gh pr merge375 --auto --squash --match-head-commit db22dd76bd6dbbbee94234c3cfd919ff6539ead3`. Wait production build of squash SHA; promote if custom aliases remain old; verify actual www.netflux.blog deployment identity. Set `/tmp/notes-date-fix-target.json` to production origin, phase production, no quick flag, exact commit/deployment/source hashes, then run `/tmp/notes-date-fix-browser-active.mjs` (14cases). Inspect screenshot/results, confirm cleanup prefix0, update PR body/checkpoint and report. Previous baseline rollback deployment at inspection was `dpl_2UAV3NHR5j56pQZT34CRgSQdajJG`/`ab7cf0d09b739fdb77389e658bf7d5f1db0bb3c7`; recheck before promotion because other main releases may have moved it.

PAUSED BY USER — 16 November 2026: user explicitly requested stopping monitoring to save tokens and will prompt again. Stopped the local CI polling cell and exact owned gh-watch processes; remote GitHub checks were not cancelled. Do not resume monitoring, merge or deployment until the user prompts again. No merge/promotion/production date-code change has been performed.

Resume checkpoint: worktree `/Users/j/.codex/worktrees/b105/Lifebook`, branch `codex/fix-notes-date-rendering`, final head `db22dd76bd6dbbbee94234c3cfd919ff6539ead3`, base/main `92d01370` including mergedPR374. Ready PR375 is attached. Six intended files; application hashes still match accepted local evidence. Final Security/Catalog/scope/preview and CI lint/typecheck/full units/build passed; final CI43735126862 was last observed running E2E (started2026-11-15T16:31:57Z). Its current/final outcome has deliberately NOT been checked after the stop request. Final security43735126571 passed. Live18newcase execution/counts/flakes and complete E2E verdict remain unreviewed. Local accepted47focused tests, extra7UTC/7LA, full14browser cases on5zones/DST atdesktop/mobile plus2combinedSG cases, both builds, lint/types/Sharp/CSS passed. Failed attempts are retained in evidence; all three own test accounts/reflections cleaned, no owned app server running. Local checkpoint edits remain uncommitted and output/ untracked; do not broadly stage them or restart CI just for checkpoint changes.

Exact next action ONLY after resume: read this section, inspect CI43735126862 and PR375 without rerunning tests, fetch main and check final scope/history. Extract the18timestamp cases and all retries/failures from completed CI report. If every required gate passes and scope remains clean, enable matched-head squash auto-merge with `gh pr merge 375 --auto --squash --match-head-commit db22dd76bd6dbbbee94234c3cfd919ff6539ead3`. Then wait for production build of squash SHA, promote exact production deployment if needed, verify actual www.netflux.blog identity, populate `/tmp/notes-date-fix-target.json` with production origin/phase/commit/deployment/source hashes (no quick flag), run `/tmp/notes-date-fix-browser-active.mjs` for14livecases, inspect screenshots/results and own-fixture cleanup, update PR body/local checkpoint and report. Existing user deployment authorization persists subject to this explicit pause. No further approval question is needed once user resumes.

RESUMED — 16 November2026: user resume restores authorized fix/test/deploy work. CompletedCI43735126862 had2510unit passes/324opt-in skips; Security/Catalog/scope/preview/build passed. E2E245passed,18failed,1flaky,132skipped. All18newcases failed before UI at fixture insert PT409CONTENT_REVISION_CHANGED: fresh seed has a non-null reading_revision after its segment insert, while the older hosted fixture book retained legacy null revision. Corrected fixture to read and supply matching content_revision; no application/schema/guard/acceptance change. Existing tablet Notes opening timeout passed on retry. Do not reuse failedCI as release approval.

Reassessed fixture verification rather than blindly rerunningCI. Started owned isolated loopback Supabase `netflux-notes-date-20261116` under `/tmp/netflux-notes-date-local-20261116`, ports5842x, replayed122migrations/current seed. No existing local projects modified or production data copied. Own local dev app3454 uses only local keys and placeholder provider config. Current test file UTCdesktop pilot passed1case7.4s, then all18actual timezone/viewport cases passed1.3m,1worker/retries0/skips0. Typecheck/targeted lint passed. Before cleanup SQL verified0fixture auth users/0reflections/non-null seed revision/122migrations. Local app stopped; exact owned Supabase containers/data volumes being removed. Private logs only/tmp; no production keys copied. Product files/source hashes remain unchanged. Production probe helper now also copies the existing book revision when inserting its own synthetic reflection. Existing14case built-browser evidence remains valid; final14production cases still pending.

User asked why this small fix took over an hour (annotation1). Answered frankly: application change is small/completed early; long requiredCI cycles plus avoidable fixture mistakes caused the delay, and local fixture verification should have preceded fullCI. No scope expansion. Exact next action: finish owned local cleanup, commit only corrected E2E/evidence/checkpoint, push, require finalCI and inspect new18cases, then matched-head squash merge/exact production deploy14livecases under existing authorization. Keep monitoring bounded/quiet to respect token preference; do not rerun unchanged application tests or model trials.

## Redis limiter connection pool — 15 November 2026 (Singapore)

Implemented on `codex/redis-limiter-pool` in `/Users/j/Desktop/Lifebook-redis-limiter-pool`, from freshly fetched `origin/main` `ab7cf0d0`. Implementation commit `de436ea8e3d03995755a1ff40013e876d15f6e38`; subsequent evidence/status-only commit does not alter the tested application. Original `/Users/j/Desktop/Lifebook` main and its uncommitted investigation artifacts preserved. One agent, no delegation or provider generation calls. Managed worktree setup stalled without an artifact; ordinary isolated Git worktree used.

Limiter-only HTTPS Pool (`undici@7.30.2`) retains idle sockets up to 60 seconds. No global dispatcher/fetch replacement; SDK serialization, auto-pipelining, sync tokens, retries, quota keys and failure policies preserved. Compatibility testing caught the SDK custom-requester constructor skipping auto-pipelining; fixed before the verified build. Public lookup cache and Reader caching unchanged.

Evidence: [implementation and verification](evidence/redis-pool-implementation-20261115.json). Full lint/typecheck/build, dependency posture, bundle/client boundaries, 162 focused tests pass. Native Node24.22.3/Undici7.30.2 served the built app: 8/15/30-second idle reuse, socket-close recovery, 16 concurrent admissions, and two-process shared quota (30 allowed/6 denied of 36) pass. All five controlled upstream failures reject protected work with 503 and recover; the 6-second delayed response rejects at 5.018 seconds. Redirect target received no credentials. Actual snapshot/admin POST auth rejects anonymous requests with 401. All seven smoke checks pass at desktop/mobile viewports (14 passed, no skips).

Disposable hosted branch `ekgipojzblvxqlpijqno` started with zero users/content, replayed 122 migrations, matches all 14 production schema categories and fresh type contracts, passes six permission checks and DB-002 behavior proof. Advisor differences are expected unused indexes on synthetic data; security INFO findings match production. Branch and private credentials deleted, owned app/TLS listeners and disposable Redis stopped/removed. No production database write or migration. Five moderate dependency findings in the existing Sentry/glob/minimatch chain are identical on main; no high/critical or new Undici finding. Harness setup failures and corrections retained in evidence.

Release: [PR #374](https://github.com/Jseow008/ThePlayBook/pull/374) is ready. Rebased onto `e3c6299b` after #370 merged; resolved STATUS only, preserved both task checkpoints. All seven tested implementation/package/test file hashes are identical, and 115 incoming Reader/Audio component tests pass. GitHub file scope is clean; PR scope gate is pending. Do not enable auto-merge before that gate passes. Do not wait for merge or production; user will request status later. The earlier hosted diagnostic median 396→131ms is prototype evidence, not a new live-app result. Exact next action: publish the conflict resolution, recheck GitHub scope, wait only for PR scope, enable squash auto-merge, then report without starting Reader caching.


## Reader audio resume fix — 15 November 2026 (Singapore)

Branch `codex/reader-audio-resume`, worktree
`/Users/j/.codex/workspaces/netflux-reader-audio-resume`, based on PR #369 at
`4dd0d17d369fba91ad36fa22c9f9dca3da18b5ac` (parent #368 remains unmerged).
Native playback and explicit main/mini seeks now finish automatic resume setup
for the current reader entry. Late progress and first boundary saves cannot move
active audio. Initial section/local resume, queued pre-metadata resume, audio follow,
controls, and guest-to-account audio-position persistence are retained.

Eight new reader/player integration regressions pass; five failed before the fix.
Focused reader/player/header/sync suites passed. Lint, typecheck, production build,
Sharp traces, critical CSS and 34 capacity harness checks passed. Full unit suite:
2465 passed, 318 skipped, one inherited `tests/security/rls-policies.test.ts`
assertion failure (`) <> 65`); independently reproduced on unchanged PR #369.
No RLS/migration change in this fix. Disposable account browser checks passed
real snapshot/mutation/cloud read-back, fresh and returning guest/account playback,
10-second delayed hydration, 390px controls, and uninterrupted actual MP3 playback
through segment 3 at 2x with zero seeks. Fixture signed out/deleted; no library rows
remain. One natural-playback selector error retained; corrected isolated playback
check passed without repeating account scenarios. Browser coverage is Chromium,
not physical Safari/iOS. Sanitized evidence: `docs/evidence/reader-audio-resume-20261115.json`.

Implementation commit `19c658a6`. PR [#370](https://github.com/Jseow008/ThePlayBook/pull/370)
is ready against #369 with `stacked-pr`; remote six-file scope verified and PR scope
passed. Release only after #369/#368 and their gates; refresh/retest against main
before production merge. Inherited full-suite failure remains open on the parent.
Next: resolve/release parent PRs, retarget this change to current main and rerun
required checks. No production deployment or merge performed by this task.
One agent; no delegation/provider calls. Original dirty worktree untouched.

## Intentional Search analytics — 15 November 2026 (Singapore)

Implemented on local `main` in `/Users/j/Desktop/Lifebook` at the user's explicit
request, based on freshly fetched `982b9feb` (#367). Publish via a separate
`codex/intentional-search-analytics` ref/PR; never push protected main directly.
PRs #368/#369/#370 were all open at start (#370 had failed validate/security);
none of their feature commits are included. Original unrelated STATUS edits from
`codex/browse-personal-loading` preserved in stash
`3be58cc99f99a55214e979bd28c7f43af0a0762a`; untracked `output/` left untouched.
Other worktrees unchanged. One agent, no delegation/provider generation calls.

Dedicated `search_query_completed.query_text` retains completed public catalog
queries, including 600ms automatic searches, with trigger, outcome/result count,
search_id and journey_id. Filter-only reruns, pagination and result clicks reuse
search_id without text; click includes content_id. No draft, superseded, failed,
input-empty or repeated-effect raw-query events. Existing timing events remain
metadata-only; unmeasured Back/link completions do not invent latency samples.
Event whitelist explicitly classifies the narrow text exception; notes/library
search, note/highlight/chat text protections remain. Privacy now discloses purpose,
automatic searches and signed-in association. No claim of anonymized query text.

SDK URL masking plus loaded-time persistence repair covers initial/session/person
URLs before flags; before_send removes nested automatic duplicates. Strict-origin
referrer policy omits same-origin Search paths/query from request headers. It also
reduces referring-page attribution to origin. Recent-search history, analytics
identity/session IDs and deferred SDK initialization are preserved. Historical
PostHog data, retention/access settings, production database/config and server
latency remain unchanged. No database-facing application/data-path change;
OPS §2.2 disposable hosted database gate N/A for this telemetry/copy release.

Clean locked install, final production build, lint/typecheck passed. Focused34
unit/component/config checks pass. Built-app mobile390x844 and desktop1440x900:
8 checks pass (Privacy/overflow, filter journey, automatic/submit/recent/draft/
duplicate handling, initial/session/flag metadata and returning identity/cookie/
storage cleanup). Test telemetry intercepted before ingestion. Earlier browser
setup lacked CATALOG_SEARCH_CURSOR_SECRET; stopped, supplied a random local-only
runtime value, retained failure log. Final build includes the retry/effect guard;
no production credential/env file changed. Initial4 checks also passed against
the first build. Logs `/tmp/lifebook-intentional-search-*.log` (temporary).

Next: inspect exact commit/file scope, open PR and retain required checks; after
merge and automatic production admission, pin alias/deployment SHA and verify
mobile/desktop Search and Privacy with synthetic intercepted telemetry. Report
before server-latency work. Production verification/release still pending.

## Mobile startup improvements — 14–15 November 2026 (Singapore)

Active `codex/mobile-startup`, `/Users/j/Desktop/Lifebook-mobile-startup`, current
base `913351d5` (#366), head `ee8ac916` plus pending test-only CI correction/docs.
Initially branched from freshly fetched `f94320d3`. Original dirty app/cache/region/
555 worktrees untouched. One agent, no delegation, no model/provider calls. Authorized
startup improvements and mobile/desktop verification; report before further groups.

PostHog was eager in instrumentation-client and lib/analytics. Lightweight FIFO now
defers SDK until windowload+idle (1500ms bound), expedited by interaction/hidden
visibility. Preserve queued event URL/time, identify/reset order and original empty
host/token disable guard. Sentry remains eager; import/init failure isolated. Browse
cover-only decorative blur sizes256→128px, low priority; foreground art/sizes, layout,
copy/fonts and data paths unchanged. No DB/auth/query/hydration/mutation application
change; OPS§2.2 hosted database gate N/A. No region/plan/schema/production-data change.

Frozen36-load comparison: three alternating rounds, Home/Browse/Saved, mobile390/DPR2
1.6Mbps/80ms/4xCPU and desktop1440/DPR1 native. Matched Preview config/defaultiad1,
batch bom1; reduced motion fixes first hero frame,8s observation, prewarmed batch.
All36 HTTP200/ready, visible images loaded, no overflow/render faults/HTTP failures.
Mobile Browse LCP5.144→4.768s, blurred cover41→9KiB (640→256 physical pixels). LCP
target changes blur→foreground, but unchanged foreground first download also ends
5.131→4.745s. Saved lookup3.872→3.474s; JS completed before lookup442→373KiB.
Content-ready4.784→4.786s: no full Library speedup established. Home LCP.884→.840s.
Desktop Browse LCP.600→.700s with streamed HTML end.348→.467s; no universal desktop
speedup/no timing-regression claim. SDK deferred, not eliminated; eventual JS similar.
Small lab sample, not real-user/cold-server/global evidence. Protected routing disables
HTTP cache equally; failed cache-override pilot retained, cached timings excluded.
Later duplicate image transfers in protected runs are a cache-interception artifact,
not normal production download behavior. Native baseline12 loads passed Home/Browse/
Saved fresh+repeat on both profiles, real zero-transfer/nonzero-body script reuse
(memory cache, no CDP disk hits). Single sequential production cells are not causal
latency evidence. All timings retained; no favorable rerun/tuning of frozen samples.

Measured app `2bc94405` at originalbasef943. Final empty-host guard `c2aa8630` restores
original disabled-config behavior; configured host verified nonempty, relevant path
unchanged. Rebased onto #366 after STATUS-only conflict, preserving both workstreams.
Startup source hashes identical after rebase, unrelated Notes route not loaded/
prefetched by measured pages. Evidence records reuse limits, exact hashes and results:
[sanitized record](evidence/mobile-startup-20261115.json). Private artifacts/scripts
`/tmp/lifebook-mobile-startup-20261114` (0700). No further benchmark needed for the
subsequent test-only fixture correction; application bytes are unchanged.

Local full unit2469 pass/318 intentionally skipped; capacity harness34 pass. Final
focused35 across6 files pass, lint/typecheck pass, all remote production builds ready.
Mapped-origin Preview QA passed4 mobile/desktop delayed/blocked SDK cases: first
Home/Browse pageviews once, original timestamps, Library ready, visible images, no
render faults/overflow/HTTP failures. Normal-motion screenshots inspected. Same final
source atc2aa also passed. Direct Preview initially blocked canonical production
analytics host by CSP; origin-mapped owned Preview setup resolved this without config
changes. SDK ingest locally intercepted; no synthetic analytics sent. Route-shutdown
handling and diagnostic redaction fixed; never print credential-bearing headers.

Separate finding: explicit Search event/pageview URLs and original queued times pass
both viewports, but SDK automatic session-entry/initial-person metadata contains raw
Search q. Independently reproduced unchanged baseline and candidate. This startup
change does not fix it; no full-payload privacy claim. Recommend separate follow-up.

PR [#367](https://github.com/Jseow008/ThePlayBook/pull/367), squash auto-merge enabled;
Git/local scope clean and PR scope passed. Initial CI superseded by #366 rebase.
Rebased CI43617237897 passed lint/types/units/build, Security43617237941 and catalog
passed, but2 Notes phone E2E timed out;226 passed/132 skipped. Main913 independently
fails same test in43616979211. Artifact action logs show expected persistent local
snapshot warning covering Send. Test-only correction closes exactly that warning via
normal Close toast control; no forced clicks/skips/timeouts/assertion relaxation or
Notes product/data change. Local pinned Supabase2.95.2 isolated project
mobile-startup-ci-20261115/583xx, full117 migrations latest20261105094614, app3466:
2 failed-phone cases pass first, remaining4 pass, zero retries/skips. Six synthetic
accounts globally signed out/deleted, DB count0. Owned server/containers/volumes
removed, local access keys deleted, retained logs redacted. Existing local stacks
untouched (default old86-migration stack inspected only). Targeted lint/types pass.

Next: commit fixture correction and evidence, fresh main/scope check, push and update
PR validation. Restart watch-pr.cjs after push; its previous session49234 exited on
failure. Main watcher28553/watch-main.cjs still waits for merge.json. Do not bypass
required PR or post-merge validate/Security Validation gates or manually promote.
After exact released alias/SHA: native-audit.cjs Home/Browse/Saved/Reading/Completed
fresh+repeat on both profiles (20 loads), production qa.cjs and qa-search.cjs with
ORIGIN=https://www.netflux.blog, inspect screenshots/traffic/cache. Record release,
cleanup, final findings and stop before another group. Do not push progress-only
notes during CI (would restart checks). No pending user permission or paid branch.

Owned temporary CLI Previews: control dpl_9uoThrn2Nn9FfXADqBMktJTYcWqa; combined
candidate dpl_9oxncGuVgieJnnybuTcJMh8PrUzW. Initial dpl_Gk8LBawvaYiP6DxURX2rNUbUAdvQ
already deleted. Remove remaining2 exact IDs and private0600 access.json after live
verification. Git-managed PR Previews c2aa dpl_G3yYLF1rZB54mXbkxfe4qqEmxAvT andee8
 dpl_2roA8fbXyF6uLA52iWSP6CzYrQfr are automatic resources, not manually promoted.
Baseline detached worktree `/Users/j/Desktop/Lifebook-mobile-baseline` atf943 retained.
CLI65.12.1 fallback works; MCP env403 resolved via native metadata; development env
pull deleted immediately, never use env-run. Production baseline identity was
 dpl_9XcM4Tsr9rVHp24p2TXtQjWbuXHJ. Verify current alias; #366 has separate failed-main
checks and may still be unreleased. Do not assume any newer deployment is live.


## Notes panel opening fix — 15 November 2026

User authorized fix, tests and deployment after all checks pass. Fresh managed worktree `/Users/j/.codex/worktrees/fix-notes-panel-opening/Lifebook`, branch `codex/fix-notes-panel-opening`, base `f94320d3`. Old Luna investigation/status/artifacts preserved. One agent. No commit/PR/release yet; production unchanged by this fix so far.

Localized client-only change in `app/(public)/notes/client-page.tsx`: UI query writes use Next-supported synchronous native history/current browser query, stale search snapshots are ignored, external URL state applies before controls reflect it back, and context self-registration preserves the child instance/key. Different requested contexts still remount. Layout/copy, Luna settings, data hooks/API queries/auth/replay logic/schema and notes persistence are unchanged. This corrects UI URL/component lifetime, not database-facing code; no migration, production db push or hosted schema replay applies. A new permanent E2E regression creates/removes only loopback Supabase users, mocks a delayed response, and covers all six configured viewports. It disables trace capture and rejects non-loopback fixture targets.

34 component checks pass, including automatic context registration before opening snapshot delivery, no remount, rapid Close/reopen and external filter/context navigation. 88 related focused checks passed before the final native-history state-argument correction; 34 affected component tests were rerun afterward. Full lint, final targeted lint, typecheck and final production build passed. Initial full suite concurrent with build had 2,464 passed/318 skipped and two existing 5000ms timeouts (Brain rapid-filter/ContentForm reversion); affected two-file rerun with two workers passed all 44 without increasing budgets. All 34 capacity-harness tests passed; final CI must give the full clean run.

Accepted built-browser check passed fresh opening (no RSC opening navigation), Close/reopen/draft retention, Back/Forward with filters/panel state, pending 2.5s mocked stream completion without cancellation, reload transcript recovery, and mobile full Notes chat/no overflow. No page exceptions. Failed acquisition retained: initial use of existing Next private history state prevented its URL-hook notification; read installed framework implementation/docs, corrected new writes/probe to supported null state, rebuilt, then passed. New E2E fixture cookie callback type corrected before final typecheck. A background Library snapshot-sync warning in isolated local config is disclosed, not claimed fixed or server-qualified. Two synthetic internal accounts/reflections across browser acquisitions globally signed out/deleted; owned port 3450 server stopped; no copied credentials, live model/index calls, public content or existing reader records changed.

Hash-bound focused evidence: [opening fix](evidence/notes-panel-opening-fix-20261115.json); full private-test artifacts/screenshots under `output/notes-opening-fix-20261114/`. Exact next action: commit only app, component/E2E regression tests, evidence and this checkpoint; inspect scope, push/open ready PR, attach it, require all CI and preview checks. Then squash merge under existing deployment authorization, promote exact production build if needed, verify the live Notes opening and one real response with disposable records, and clean up. No pending product decision or blocker.


## Single content expiry refresh — 14 November 2026

Hosted verification complete; release pending. Authorized item1 only; mobile startup
is deferred. Worktree `/Users/j/Desktop/Lifebook-content-refresh`, branch
`codex/content-expiry-single-refresh`, final base `4bb35505`, tested application
candidate `0edb36fe` (rebased from initially tested `cb824e70`/base`a9ad1c96` after
unrelated main #364 landed). Original dirty and previous audit worktrees untouched.
One agent, no delegation. No UI/API-contract/freshness-limit/region/schema changes.

Cause: Next's background cache refresh and our strict60-second guard each queried
the database. Candidate shares the callback's promise with the guard. It still
rejects refresh failures and refreshes when the framework starts no background read.
This coordinates within one lookup invocation, not a distributed lock across servers.

[Hosted evidence](evidence/content-single-refresh-hosted-20261114.json) binds final
candidate, schema/security/application proof and byte-identical reused cache inputs.
Baseline regression reproduced duplicate reads. Candidate37 focused tests pass;
final cache/API/health set31 passes; lint and TypeScript pass. Real installed Next
proof: miss1/fresh0/expired1 reads, expired was2. Hosted production HTTP proof counts
one read after actual61s expiry, returns authoritative withdrawal, and next lookup
hits with no new read. Publish/edit/withdraw/republish/delete/replacement invalidation
and30then429 admission pass. Final combined build and all7 hosted smoke pass with
no skipped checks. Mobile390/desktop1440: all3 Library views plus3 revisits use one
lookup/three records and zero extra fresh-revisit lookups, no unavailable regions,
overflow or render errors; Browse/default and typed Search also render. Screenshots
checked, settled fixture images load. No controlled latency improvement claim.

Both isolated databases replayed117 migrations (latest20261105094614);14 schema
categories/fresh public types match production;6 permission checks plus transactional
DB-002 pass. Security advisors match same12 intentionally locked private tables;
unused indexes differ by fresh synthetic query history (final31 vs production13),
Auth INFO advisory same. Production push/DDL not applicable. No AI provider calls,
production/private data copying or production data writes. Placeholder AI keys only
satisfy presence readiness; local real Redis runs behind a test REST adapter.

Cleanup complete for branches `8ff1c267-6ebf-4969-adf7-bfa05a77a67d`/project
`beqgsldqprtfakvileij` and `b6245cd9-fead-4b91-ae96-bab543452e5e`/project
`dtcrctmgnblnugrhpwak`; parent `xmuqsgfxuaaophxnwure` list shows only main.
Owned app3202/Redis8402/container stopped and credentials/workdirs removed.
Cost approval reused at rechecked$0.01344/hour; billed cost not measured.
Private sanitized artifacts `/tmp/lifebook-content-refresh[-final]-20261114`.
Setup issues preserved: external node_modules symlink rejected by Turbopack (physical
clone fixed); initial local admin smoke lacked forwarding IP (corrected ingress);
second branch initially exposed credentials before migration replay completed
(waited for FUNCTIONS_DEPLOYED/117 migrations, removed only partial own fixture,
then reran successful gate). No product fix or gate bypass for these setup errors.

Next: publish focused PR with hosted evidence before promotion; inspect GitHub file
scope, enable squash auto-merge after PR scope passes, verify deployed merge and
production Library/API at both widths, report and stop. No mobile startup work yet.

## Luna-only release preparation — 14 November 2026

Published ready-for-review [PR #364](https://github.com/Jseow008/ThePlayBook/pull/364), previous head `403e1ae2`, on `codex/luna-full-flow-test`, managed worktree `/Users/j/.codex/worktrees/luna-full-flow-test/Lifebook`, freshly fetched base `0b6a6aad`; application commit `88b9fb5d`. User authorized PR preparation and hosted verification while keeping production unchanged. Library/Notes/Author pin gpt-6-luna, reasoning none and storage off; legacy provider/model overrides are ignored, missing OpenAI credentials fail closed, and there is no escalation/fallback. Prompts, schema, budgets, quotas, citations, replay behavior and UI remain unchanged. Launch/readiness checks, CI environment fixtures and operations guidance require OpenAI. No migrations or production database push are needed; existing production migration parity was verified read-only.

User chose Jseow008/Mumbai and explicitly accepted the quoted $10/month temporary project charge. Disposable ref `uwchdhayeqhvlpocqqyz` was guarded against production `xmuqsgfxuaaophxnwure`; only isolated workdirs were linked. Full hosted replay/reset, clean candidate dry-run, all 14 schema fingerprint categories, normalized fresh generated type parity, five ACL/RLS/storage checks and DB-002 transactional highlight preservation passed. Advisors show matching expected INFO findings with unused-index differences explained by the empty workload; no warning/error regression. All seven built-application smoke checks passed with zero skipped. Exact candidate-bound evidence: [hosted qualification](evidence/luna-none-hosted-20261114.json), [advisors](evidence/luna-none-hosted-advisors-20261114.json), [provider audit](evidence/luna-none-hosted-provider-audit-20261114.json).

The production build used local TLS ingress against real hosted Supabase/Auth, Gemini and OpenAI with dedicated Redis. Browser checks passed Notes exact quotation/citation, ordinary highlight-versus-note extracts and second-account isolation; Library inventory, editorial/personal attribution and actual followup-button click; author grounded reason, injected-instruction rejection and a second unsupported reason without previous-answer carryover. Mobile author had no overflow; accepted runs had no page exceptions or chat API failures. Invalid input returned 400 without provider spend. Synthetic hosted sessions used actual password authentication/SSR cookies; hosted outbound email and production Vercel/Upstash transport were not tested. Targeted synthetic coverage does not establish broad accuracy or production latency. Historical 168 low responses remain unchanged and do not qualify none.

Failures retained: initial candidate spend policy disabled (no Luna request), enabled a bounded candidate-only allowance before pilot 2; initial smoke 6/7 because HTTPS callback reached HTTP listener, corrected test TLS transport before clean 7/7; first extended recorder timed out after server completion, replaced DevTools response-event capture with per-request browser-native stream copies; remaining acquisition completed chats but final cleanup query hit transient CLI connection failure. These failed acquisitions were not used to qualify the candidate. Corrected complete acquisition and separate Notes extract acquisition passed. No prompt/model tuning or provider-result retry loop. An attempted candidate managed-postgres password change was denied; restricted worker-role setup then succeeded. Production was never mutated.

Validation: 137 initial focused tests, 205 security tests, full lint, production build and final typecheck passed. Full unit run had 2,440 passed/318 skipped/one failure from the remaining Anthropic-only readiness fixture; corrected that fixture and the final affected set passed 71 tests across five files, including launch/workflow contracts and fresh hash-bound none provenance. Earlier stale-provider/low-provenance expectations and missing FFmpeg were corrected with affected reruns; original failures remain in local logs. No application code changed after hosted qualification. All 34 capacity-harness tests passed. Nonsecret supplementary logs/screenshots are local under `output/luna-hosted-20261114/`; scratch infrastructure is excluded from the PR.

Cleanup confirmed: fixture accounts/content removed, candidate project deleted and absent from project list, owned test services stopped/removed, temporary credentials/private types/link workdirs deleted. No unrelated services touched. Sixteen observed OpenAI calls across hosted attempts all returned HTTP 200 using Luna none; 20,099 input tokens (3,592 cached), 1,882 output tokens; estimated OpenAI $0.002628, excluding Google/hosting and not an invoice. Actual temporary Supabase billed amount is unconfirmed. One agent; Codex token/precise wall-clock usage unavailable. GitHub file list matches the intended 25 files; PR attached to this task; automatic merging is disabled. Latest recommendation check: PR scope, validate, Catalog Search Evidence and Vercel preview passed. Security Validation failed during dependency installation because the npm registry connection reset while downloading Playwright (ECONNRESET), before completing security verification; no security finding was established by that failure. GitHub reports merge state DIRTY, requiring conflict resolution against current main. No rerun, branch change, merge or deployment was performed during this read-only recommendation check. This publication checkpoint is local/uncommitted to avoid restarting unchanged application checks solely for a status edit. User authorized conflict resolution, security rerun and updated-preview verification, with production unchanged. Merged main `a9ad1c96`; the only conflict was this shared status document, resolved by retaining both workstreams and the latest local checkpoint. Application/chat files and qualification hashes are unchanged; incoming content-cache code was already on main. Exact next action: run affected interaction/provenance checks, push the resolved candidate, wait for its required gates and inspect its exact preview. No new paid benchmark is needed for a documentation-only conflict resolution. Await a new user rollout instruction before auto-merge, deployment or production changes.

Repair follow-up authorized by the user's “Proceed”: merged current main `a9ad1c96` into `071b5918`; only conflict was the shared status document, retaining both workstreams. GitHub scope remains the intended Luna files; no incoming cache files appear in PR scope. All 130 targeted chat/cache/provenance checks passed. Initial repaired security run reached SQL replay, then exposed historical low-v3 records incorrectly compared to current none-v4 settings. Fixed only the replay harness/CI flag with independent frozen historical low settings, preserved every raw response/input hash and quality threshold, and explicitly labeled report scope as historical. Current none qualification still requires the separate hosted artifact and exact current code hashes. Typecheck, 23 affected tests and targeted lint passed; await the repaired required security/database run. No application runtime changes or new provider calls in this follow-up.

Exact preview `dpl_CxUC1j4sEDRtG6BjpgSPq1TjiuZu` / code `071b5918` is READY. Authenticated connector confirmed Browse/Ask/Notes/public preview/read HTTP 200, shallow health 200 and all three POST-only chat routes GET 405. This does not prove signed-in answers or anonymous POST denial. Direct browser access remained behind Vercel login after unsuccessful scoped share/header/query attempts; no browser generation claims accepted. Environment metadata inspection was denied (403); no authenticated Vercel CLI exists. Manual 15-minute share was revoked and private access file deleted. Narrow evidence: [preview acquisition](evidence/luna-preview-pr364-20261114.json). Preview points at production Supabase, so no account/content fixtures or model questions were created there. Production remains unchanged and automatic merging stays disabled. Exact next action: push this historical-replay correction, require final CI/security/scope gates, confirm the new preview identity, update PR/checkpoint, and report readiness with these limits. Await explicit rollout instruction before merge/deployment.

## Luna none reasoning full-flow qualification — 14 November 2026

Completed in managed worktree `/Users/j/.codex/worktrees/luna-full-flow-test/Lifebook`, branch `codex/luna-full-flow-test`, base/HEAD `c87833c9`; candidate remains uncommitted and unmerged. Only application changes are selector reasoning low→none (including its type) and explicit Luna-none options for generated Library answers; author already used none. No prompt appendix, Sol call, production database/configuration change, PR, push, auto-merge or deployment. Local Supabase configuration was restored after testing. No UI/layout/copy changes.

Built the production application with locked dependencies and ran actual Playwright UI → local Next routes → fresh local Supabase/Auth/Postgres → real Gemini embeddings/index worker → real Luna → streamed UI. Dedicated Redis backend with local HTTP bridge, rather than remote production Upstash. Verified Notes exact quotation and signed citation popup, ordinary highlight-versus-note extract, no-match excluding another account's private reflection; Library inventory, editorial/personal attribution, and actual generated followup-button click; author explicit reason, injection rejection and missing reason across two turns without previous-answer contamination. Inspected desktop Notes/Library and mobile author screenshots; no console page errors in accepted runs. Invalid payload returned 400 without adding provider spend operations. Production build, typecheck, targeted lint, git diff whitespace check, and 137 route/selector tests passed.

Provider observer recorded 15 OpenAI requests, all gpt-6-luna with reasoning none, 13 completed HTTP 200 and two interrupted during failed recorder cleanup. Provider-reported completed usage: 15,983 input tokens (1,802 cached) and 1,605 output tokens; estimated OpenAI $0.002239, not an invoice and excluding interrupted work/Google. Server observed 24 Gemini requests plus seven direct source embedding requests from the fixture harness. No SDK automatic retries. Targeted correctness check, not statistical latency or broad quality qualification. Accepted browser timings include Notes quote 3.42s, Library attribution 5.14s, author known reason 2.45s and unsupported reason 1.48s in these local samples.

Failures preserved: two initial pilots stopped before Luna because local NOTES_REPLAY_KEYS was missing; fresh local keys fixed the setup. Third pilot completed all three chats and citation but failed a harness expectation of CSRF 403 instead of actual schema-invalid 400; pilot-review.json accepted only the completed chat evidence without relabeling its failed outcome. Initial fixed acquisition completed Notes then DevTools response.text failed reading Library body. Remaining acquisition used browser fetch clones, but review found an earlier completed stream could be mistaken for a later turn; affected claims rejected. Final stream-confirm acquisition bound capture offsets to each request and passed Library followup and two-turn author assertions. Ordinary Notes extracts were separately confirmed with the corrected recorder. No model/prompt tuning against results, no favorable model-result reruns, and no hidden failures. Scope/evidence provenance and limitations are in `output/luna-full-flow-20261114/summary.json`, per-attempt sanitized records, provider audit, screenshots and readable `report.html`; private infrastructure logs remain `/private/tmp/luna-full-flow-evidence/`.

Cleanup verified: zero disposable fixture users/content; owned local app/bridge stopped; only `netflux-luna-flow-20261114` Supabase services and volumes and `netflux-luna-flow-redis` removed. Copied API credentials in the private environment file and local-key startup log deleted. Other pre-existing Docker services untouched. One agent; Codex token/precise wall-clock usage unavailable. No implementation blocker remains for these targeted local paths. Exact next action: report that Luna none passed local end-to-end checks; any rollout remains a separate action with normal PR/release gates and hosted-environment smoke checks. Do not claim production ingress, hosted latency, full authorization audit or broad semantic coverage from this sample.

## Content lookup caching/reuse — 14 November 2026

In progress on `codex/content-cache-reuse` in `/Users/j/Desktop/Lifebook-content-cache`,
based on `0b6a6aad`. Original dirty worktree is untouched; one agent, no delegation.
Production baseline at 390px and 1440px: three Library views made three lookups,
returning six records for three unique items. Candidate needs one lookup/three
records on both profiles, with zero additional calls on three revisits and no
unavailable placeholders, overflow or browser exceptions. Browse and Search render.

Changes add a public server batch cache with canonical IDs, the existing catalog
invalidation tag and strict 60-second age checks; POST responses remain no-store.
Browser records are shared across lists, preserve display order and cancellation,
fence older responses, cache authoritative absence, and propagate refreshed/removal
results. Server remaining freshness is passed to the browser so lifetimes cannot
stack. No private reading state or persistent client storage is added.

44 focused tests pass, plus lint, standalone TypeScript and production build.
Hosted candidate uses synthetic fixtures only in project `bayymbcmehxudbwrvzjm`,
branch `fc877dbe-3ae5-4aee-8634-d7f42c07c0ba`, parent `xmuqsgfxuaaophxnwure`.
Prior temporary-branch cost authorization applies ($0.01344/hour rechecked).
Private credentials are only under the private directory named by
`/tmp/lifebook-cache-hosted-dir`; never print them. Isolated app on port 3202,
owned Redis container `lifebook-content-cache-redis`, REST adapter port 8402.

Hosted replay has 117 migrations, latest 20261105094614; isolated guarded dry-run
is up to date. All 14 schema categories and fresh public types match production.
Six permission checks and transactional DB-002 preservation pass. Security advisor
matches the same 12 intentionally locked private tables; candidate unused-index
counts reflect its lack of query history. All seven application smoke checks pass.
Initial smoke auth callback needed a local forwarding-host override; initial
replacement fixture was an unrelated draft, correctly rejected by the existing
version guard, followed by a missing version-request timestamp in the harness.
The corrected actual version/replacement routes pass. No application change was
needed for these fixture/ingress corrections.

Real hosted cache hit, canonical reordered IDs, publish/edit/withdraw/republish/
delete invalidation and actual linked draft replacement pass. The first expired
read after an external write returned the new absence with `refresh`, and cached
hits still hit the admission boundary at 30 then 429. Hosted branch deleted,
owned services stopped, and private workdir/credentials removed. Sanitized proof:
[hosted verification](evidence/content-cache-hosted-20261114.json), candidate
`441d3dab8e800aaf329e22018125bd441bf7cb48`; later commits only change evidence and tests.

PR [#363](https://github.com/Jseow008/ThePlayBook/pull/363) is open. Initial CI
passed 2,457 tests, skipped 318 and failed one old overlapping-list test expecting
two requests; corrected it to assert reuse and added genuine pending-card coverage.
All 44 focused tests now pass; application behavior is unchanged from hosted proof.
Initial security and Catalog Search checks passed. Auto-merge was disabled while
correcting tests. Next: push test correction, inspect scope and re-enable squash
auto-merge only after the new PR scope check passes. Follow exact production alias, verify Library and server-cache
behavior at both widths, report before another group. No production schema or
personal data mutation; no push is applicable. Request/record reduction is
measured; latency is not a controlled benchmark. No commit changes after hosted
build affect application behavior.

## Cover-only admin saves — 13 November 2026

Focused fix on `codex/fix-cover-only-admin-save` in `/Users/j/.codex/worktrees/fix-cover-only-admin-save/Lifebook`, based on freshly fetched `origin/main` at `0c44ccc7`. No production data or schema changes; no migration required. Admin layout/copy, published reading content, and the database version guard remain unchanged.

The Most Important Thing / Howard Marks failed cover-only saves because its stored quick-mode JSON includes category and notebook_id; the API stripped these before the database compared the entire JSON. Earlier SELECT-only production comparisons confirmed this mismatch and found 475 available published items with extra quick-mode keys. The form now omits unchanged quick-mode JSON and segments on edit saves, and advances its saved baseline after successful draft review saves. The API merges validated editable quick-mode fields over stored metadata, so existing metadata survives resubmission and client-supplied unknown fields cannot overwrite it. Actual rewrites still reach the unchanged database guard.

Evidence: full local lint and typecheck passed. The full unit run passed 2,414 tests and skipped 318, with two narration failures caused by installing dependencies without the FFmpeg download; after rebuilding that dependency, the affected narration tests and current focused admin tests all passed (67 tests), and all 34 capacity-harness tests passed. Nine edition database runtime tests passed, including cover saves preserving legacy metadata and atomic rejection of hook, big-idea, takeaway and chapter rewrites. A schema-only local database copy was used with synthetic transaction-rolled-back fixtures and the existing content-replacement/version migrations. Initial database setup encountered pg_cron restrictions, ownership permissions and drift in old migration records; the final disposable copy excluded the scheduler, used its local administrative owner, and applied only the missing content migrations. No production mutation was attempted.

A temporary local browser fixture at 390px and 1440px confirmed unchanged reading fields are omitted from cover requests and a text-rewrite conflict is displayed, without horizontal overflow or uncaught page errors. These browser requests used mocked responses; real database save/rejection behavior was verified separately by the runtime tests. Existing DnD described-by hydration warnings appeared in server output. Temporary fixture files were removed. Screenshots: `/tmp/codex-cover-save-390.png` and `/tmp/codex-cover-save-1440.png` (ephemeral).

One agent; elapsed time and model usage not measured; no application-provider calls. No product decision or implementation blocker remains. Exact next action: publish the focused PR, inspect GitHub scope, and enable squash auto-merge after PR scope passes; required validate and Security Validation checks gate release in the background. Production cover changes have not been performed by this task.

## PR #275 correction in progress — 22 October 2026

Branch `codex/search-clear-topic-corrections` in
`/Users/j/.codex/worktrees/search-clear-topic-corrections/Lifebook` remains based
on `bdfe353c`; the published PR head is still `6948243f`. Auto-merge was
disabled after the independent preview review and remains off. Production has
not changed from this work.

The local correction preserves the Search layout, visual styling, ranking,
cache behavior, and stored catalog data. Search now combines an unsent query
draft with an immediate filter selection, and a delayed query navigation uses
the latest filter intent. Filter-only empty newest and popular catalogs offer
a reset action. Playwright readiness checks a static asset because the home
route can stream after Next becomes ready. Missing cursor configuration now
logs a safe reference so preview failures can be identified without exposing
the secret or query. No production configuration or database write occurred.

Evidence: 61 focused unit/component tests, typecheck, targeted lint, and
whitespace checks passed. The query/type race, filter-only reset, and
query-preserving clear browser checks passed on desktop and 390px mobile with
a local-only cursor secret and test analytics token. The local production
dependency audit reported zero high/critical findings. The previous hosted
Security Validation failure was an npm audit endpoint HTTP 400 and still
needs a passing required check; the previous hosted validate failed before
browser assertions waiting for the dev server. No hosted check has passed for
this correction yet.

Preview Disney text search remains an unresolved blocker. A protected read of
the exact old preview reproduced its generic error with no reference. Vercel
environment metadata is inaccessible to this connection (403), and the local
CLI has no authenticated installation. Missing preview
`CATALOG_SEARCH_CURSOR_SECRET` is plausible because the local instance failed
without it and passed with a local value, but it is not yet confirmed for the
preview. A temporary 15-minute preview bypass used for the read was revoked.
Next: commit/push the scoped correction, inspect the new preview's safe error
reference and runtime log, resolve any confirmed configuration issue, and
check the required CI results. Then verify query clearing and apostrophe on
preview, plus the pending save/reload/resume journey before release approval.
Historical progress conflicts and live publish/withdrawal freshness remain
open. Keep the 24 October Search baseline cutoff and do not select a rendering
change from this work.

## Independent Search verification — 22 October 2026

No implementation changes requested or made. Reviewed PR #275 at `6948243f4dfc7d543527395a890658952c4c1f26`, branch `codex/search-clear-topic-corrections`, this worktree. PR remains OPEN; preview `dpl_9abjZYxUkAHajmjDSEJizJHA3yoR` is READY but is not production. Required validate failed waiting 60 seconds for the development server (Docker image rate-limit messages also present); Security Validation failed because npm's audit endpoint returned HTTP 400, not a reported dependency finding. Neither failed check establishes a browser regression pass.

Browser observations on the exact preview:
- Consolidated Self-Help returns three items from both spellings; Decision-Making returns two from both spellings; Science & Technology returns two from both spellings. Each has one picker option; book_summary is absent.
- Rapid Podcast → Book → Business preserves Book + Business on desktop and verified 390px mobile. Mobile document width matched viewport width without overflow. Self-Help under Book includes both stored spellings.
- Filter-only Decision-Making + Podcast yields zero results and only “No content matches these filters.” There is no contextual clear/reset action. All topics restores results; this is a remaining recovery usability gap, not a claim that the query-specific clear action failed.
- Query Disney fails with “Search needs another try”; one Retry did not recover it. Production returned two Disney results. Query-preserving Clear all filters and query-specific apostrophe are therefore NOT browser-verified on this preview. No error logs were returned for the scoped window. Environment metadata access returned 403; missing cursor configuration is a code-supported possibility, not a confirmed cause. No configuration was changed.
- NEW reproduced interaction bug: starting with Podcast, fill Disney and immediately click Book; settled preview URL is q=Disney&type=podcast. On production, replace Disney with Google and immediately click Book; settled URL is q=Google with no Book filter. The query debounce can overwrite a newer filter choice. Filter-to-filter rapid actions pass separately. SearchInput's delayed navigation derives filters from its earlier props; implementation diagnosis remains bounded to this mechanism.

Temporary preview share access was revoked. Browser viewport override reset. No saved progress or library records were intentionally changed; no merge, deploy, CI rerun, or product/configuration edit. This checkpoint alone is changed locally. Single agent, approximately 12 minutes; no provider calls; token usage unavailable. Next: resolve the preview query blocker and query/filter race before release approval, then rerun the blocked query empty-state checks and continue the complete save/reload/resume journey. No complete persistence journey was claimed in this pass.

## Search empty-state and topic correction — 22 October 2026

PR #273 is live at `bdfe353c`; the reported Book → Business and offline-warning
recovery checks passed in production. The next scoped branch is
`codex/search-clear-topic-corrections` in
`/Users/j/.codex/worktrees/search-clear-topic-corrections/Lifebook`, based on
fresh `origin/main` `bdfe353c`. It keeps Search layout, ranking, cache behavior,
and stored catalog rows unchanged. The zero-result action now preserves the
query when clearing type/topic filters, and its apostrophe renders normally.
When no filters remain, the action explicitly clears the search. The topic
picker omits `book_summary` and groups only the reported spelling variants.

A read-only production category count confirmed distinct rows for Self-help
(2) / Self-Help (1), Decision Making (1) / Decision-Making (1), and Science &
Technology (1) / Science and Technology (1); `book_summary` has one row. The
Search SQL compares raw category strings exactly, so the variants previously
split results. The branch passes 60 focused Search/landing tests, typecheck,
targeted lint, and whitespace checks. A new browser regression covers the
query-preserving clear action for CI's desktop and responsive projects. Local
Playwright did not reach an assertion: the development server failed to answer
requests after two setup attempts, including with local dependencies copied.
This is a verification limitation, not a passing browser result. No production
catalog, database schema, configuration, or reading data changed. Next action:
publish the scoped PR, inspect its file list and required checks, then enable
squash auto-merge if scope passes. Keep the 24 October Search baseline cutoff,
historical progress conflict, and live publish/withdrawal freshness separate.

## Search filter and save notice repair — 21 October 2026

**22 October CI repair:** [required `validate` run](https://github.com/Jseow008/ThePlayBook/actions/runs/39623078563)
failed before the new rapid-filter test exercised either click. Its captured
page had only the Productivity topic from the CI catalog fixture, while the
test required a Business link. The browser test now selects an available topic
and waits for both client-side link handlers to hydrate before dispatching the
two immediate clicks. The Book → Business component case remains. The first
local version of the adjusted browser test reached the wrong route when clicks
preceded hydration; the hydration precondition corrected that setup failure.
The revised browser regression passed locally across all six configured
viewports; typecheck, focused lint, and whitespace checks passed. Correction
commit `e140b80e` is pushed to PR #273; its new `PR scope` check passed, and
squash auto-merge remains enabled. No production application code or test has
changed yet from this correction. Next action: inspect the new hosted
`validate` result; investigate a failure, or let required checks gate the
merge before checking production. The historical conflict and other open
issues below remain unchanged.

Branch `codex/search-filter-save-notice` in managed worktree
`/Users/j/.codex/worktrees/search-filter-save-notice/Lifebook` starts from freshly
fetched `origin/main`. Implementation commit `6f6537b1` is in
[PR #273](https://github.com/Jseow008/ThePlayBook/pull/273); its GitHub file
list matches the intended scope. The focused change dismisses the snapshot rate-limit
warning when that snapshot recovers, while retaining a separate warning ID for
mutation conflicts. Search filter actions now apply their choice to the latest
pending Search route so rapid Book → Business clicks keep both selections.
Search layout, labels, ranking, cache behavior, and reading data are unchanged.
No database or production configuration change is included.

Evidence: 80 focused unit/component tests, typecheck, targeted lint, and the
new rapid-filter browser regression on desktop and mobile passed. The full
Search browser file passed 8/10 checks; the existing query → clear test failed
on both viewports because the local catalog returned **Search needs another
try** instead of the expected **No results found**. That test does not use the
changed filter interaction. The observed failure remains unresolved and is not
counted as a passing check. No production write or synthetic production
analytics event was made during local verification.

User testing also observed a successful 2/11 save → reload, then restoration
to 1/11, five isolated recovery tests, and two internal superseded-action
events in PostHog. Those observations do not establish live disconnection
behavior or verify each superseded event's join. The historical recurring
conflict and earlier live failure cause remain open; older rejected changes
were untouched. The previously found empty-state and topic-label issues remain
open. Keep the fixed 24 October Search baseline cutoff and the live
publish/withdrawal freshness gap; do not select a rendering change from this
repair.

PR #273's GitHub file list matches the local scope, `PR scope` passed, and
squash auto-merge is queued behind `validate`, `Security Validation`, and
`Catalog Search Evidence`. Next action: investigate any required-check failure;
otherwise, after merge and deployment, verify the two reported interactions in
production without altering real reading data.

## Controlled Search collection and save → reload — 21 October 2026

PR #271 is merged as `19d7b9f8` and its production deployment was ready on
10 October at 02:29 Singapore time. The bounded Search window ends on
24 October at 02:29 Singapore time; the one-time closeout is scheduled for
10:00 that day. Do not extend the window or select a rendering change if the
eligible sample is weak.

One signed-in production visit submitted a Search query and changed the type
filter. PostHog project 450488 received distinct `search_action_started`
events for the query and filter, each followed by a
`search_journey_settled` event with the same `journey_id`. Both settled as
foreground, in-app results. The filter event had `filter_kind=type`; the
events carried route, action, outcome, result count, and query-present flags,
while the captured event URLs contained no query string. The visitor's person
properties showed `is_internal=true` and `profile_available=true`, so these
actions must remain in the internal group, outside the organic baseline. No
superseded action was induced; live collection of
`search_action_superseded` is still unverified. The controlled visit proves
collection for these two paths, not relevance, general latency, or organic
coverage. No raw query text was retrieved from PostHog.

For the deployed save → reload check, the signed-in reader moved an existing
book from 1/11 to 2/11 sections, showed **Saved**, and reloaded at 2/11 with
**Saved**. The test change was then reversed; a second reload returned to the
original 1/11 with **Saved**. Five older rejected changes for a different book
remained in **Needs review** and were not applied, discarded, or retried. This
checks one ordinary successful save path; the historical recurring conflict
and earlier live failure cause remain open.

Next action: on 24 October, report the fixed-window Search baseline using the
definitions below and state **insufficient evidence** if coverage or sample is
weak. Separately, recruit a few users for a find → open → resume-later trial
once invitees and a contact channel are supplied; keep recruited observations
outside the organic baseline. Live publish/withdrawal freshness remains
unverified. No code, configuration, schema, or direct database change was
made; the app-level test progress was restored. Evidence checkpoint branch:
`codex/search-telemetry-evidence` in
`/Users/j/.codex/worktrees/search-telemetry-check/Lifebook`, based on
`origin/main` `19d7b9f8`.

## Search measurement integrity follow-up — 10 October 2026

PR #270 merged as `786d1902`. Its field events are newly available and do not
yet establish a latency baseline. The follow-up branch
`codex/search-measurement-integrity` starts from that merge. It binds painted
results to their normalized Search route identity, labels an in-app action as
backgrounded if the tab became hidden before settlement, and emits an explicit
superseded event when a newer action replaces an unsettled one. A direct
document load has unknown visibility history before hydration, so its elapsed
time stays outside the foreground p75. Search layout, ranking, caching, and
freshness behavior are unchanged.

The bounded baseline report must group **known noninternal**, internal, and
unclassified people separately, then split query submissions and filter
changes. For each group, count distinct `search_action_started.journey_id`
after the corrected release, distinct matching `search_journey_settled` IDs,
and distinct matching `search_action_superseded` IDs. Classify each start once:
settled first, then superseded, then unresolved when neither event exists.
Report coverage as settled/started with all three counts. A start still in
flight at query time must not
be called abandoned: exclude the most recent 30 minutes from coverage and
label the remaining unmatched starts **unresolved**, not proven abandonments.
Inspect settled failure and no-result counts separately. Report foreground
in-app p75 only from settled events with `visibility_state=foreground`; report
backgrounded in-app and unknown/document timings separately. Include click
through as intent only. Do not publish a p75 comparison without its started
denominator, outcome mix, and visibility split.

The existing threshold of 30 settled actions from at least 10 known
noninternal people **per compared group** permits only an exploratory
comparison. Stop at 14 days after the corrected release and say
"insufficient evidence" if coverage or sample is weak. Live
publish/withdrawal freshness remains unverified. No rendering change is
selected from this follow-up.

Local evidence on this branch: typecheck and targeted lint pass; 11 focused
analytics tests pass, including stale results after URL advancement and a tab
hidden between action and settlement. The desktop Chromium Search query →
filter journey emits a matching action/outcome ID with foreground visibility
and a sanitized URL. The first browser setup lacked the Supabase key required
by the local proxy; the second lacked the PostHog token required to capture
events. A preflight of the four needed public settings preceded the passing
run. No application or database state was changed by those setup failures.

Implementation `fa8a0a18` is in managed worktree
`/Users/j/.codex/worktrees/search-measurement-integrity/Lifebook` and
[PR #271](https://github.com/Jseow008/ThePlayBook/pull/271). PR scope passed;
squash auto-merge is queued behind required checks. A read-only check of
PostHog project 450488 did not find `search_action_started` in the current
event taxonomy, so there is no verified corrected field baseline yet; schema
discovery alone cannot prove that no event was ingested. Next action after the
corrected release: confirm start, settled, and superseded collection; then
collect the 14-day window and report coverage, outcome mix, visibility split,
and any exploratory foreground p75. No product decision is pending. The
historical progress conflict and live Search freshness remain open separately.

## Bounded Search outcome measurement — 10 October 2026

Branch `codex/search-outcome-measurement` starts from `origin/main` at
`87aca121`. PR #269 merged with PR scope, validate, Security Validation,
Catalog Search Evidence, and Vercel checks passing. Browse recovery and the
controlled 202/429/conflict paths are verified within their recorded scope;
the historical recurring conflict and original live failure cause stay open.
The hosted gate for that release occurred retrospectively.

**One journey:** submit a catalog query or change a Search filter, then reach
clickable results or an explicit empty/error state. **Primary outcome:** time
from the action to the rendered outcome, reported separately for query and
filter actions and for in-app versus document navigation. A result click is an
intent signal; it does not by itself prove relevance. **Hypothesis:** topic
filter changes with an active query take longer than plain query submissions,
because category stats currently resolve before those filtered searches start.
No rendering optimization is authorized from historical browser timings alone.

PostHog project 450488, last 30 days at 2026-10-09 17:25 UTC: 65
`search_performed` events on `/search` across five people; 57 unfiltered and
eight filtered. Person-property segmentation finds 19 events marked internal,
27 marked noninternal from one person, and 19 without an internal label.
Those groups overlap in people and are not a representative external cohort.
Existing events fire only after results render, do not record the action start
or readiness time, and do not distinguish filter changes from a query with a
filter. `search_failed` was not seen in the last 30 days. This is a coverage
baseline, **not** a latency or relevance baseline.

The branch adds action and settled timing events without raw query text,
plus result-click intent, while preserving normal Search layout, ordering,
cache behavior, and result logic. Unqueried catalog read failures now show an
error instead of being mislabeled as empty results. Before any later rendering experiment, use
only known noninternal traffic for the field baseline; report anonymous or
unclassified traffic separately. Require at least 30 settled actions from at
least 10 noninternal people in each compared action group; otherwise the
comparison is inconclusive. Stop the baseline collection at 14 days after
release, even if the sample is insufficient. A later experiment must hold
Search failures and zero-result behavior to the matched baseline and must not
regress primary p75 action-to-outcome time by more than 20%. Live
publish/withdrawal freshness remains unverified and requires its own check.

A read-only PostHog count found 124 earlier Search outcome events whose
automatically attached `$current_url` contained `?q=`. No query values were
retrieved. The branch overrides that property for future Search events; the
historical events remain in PostHog and are outside this measurement PR.

Local evidence: focused typecheck, lint, and 50 Search/analytics component and
unit tests pass. Search route desktop and mobile responsive checks pass with
only public Supabase settings. One local browser setup initially lacked those
settings; it made no valid UI assertion. A focused PostHog browser check then
exposed a Strict Mode effect restart that canceled the paint timer; the guard
was corrected and the same query-to-filter event check passed. This check uses
intercepted analytics requests and does not establish production field latency.

Implementation commit `d8c300d0` is in managed worktree
`/Users/j/.codex/worktrees/search-outcome-measurement/Lifebook`. [PR #270](https://github.com/Jseow008/ThePlayBook/pull/270)
passed PR Scope and has squash auto-merge queued; validate, Security Validation,
Catalog Search Evidence, and Vercel were pending at this checkpoint. No product
decision or database change is pending. Next action after merge: verify the new
events are collected, then stop baseline collection at the stated 14-day limit
and report whether the noninternal sample is sufficient. No broad recovery
retest or rendering change is in scope.

## Retrospective snapshot release verification — 10 October 2026

Released implementation: PR #267, squash commit `53171382`. The signed-in production Browse → Continue reading journey restored the Disney book at 1/11 and showed Saved. This does not exercise the 202 or 429 paths, and the historical recurring conflict remains open. The required disposable hosted verification was not run before promotion; the owner's direct-production request was incorrectly treated as a waiver. Any later hosted result must be labeled retrospective and cannot change that release-process fact.

The owner authorized a short-lived Micro project after production-only testing proved unsuitable for the destructive replay and controlled failure paths. Candidate `edwncosytodqwxvtizgr` was isolated from production `xmuqsgfxuaaophxnwure`, replayed all 113 released migrations after a clean reset, matched all 14 schema fingerprint categories and generated type contracts, and passed five SQL security checks plus the DB-002 transactional proof. Security advisors found no candidate-only warning; the two existing `public.search_catalog` warnings also appear in production. The production build and typecheck passed; all seven application smoke checks passed after two isolated harness settings were corrected. The candidate, its synthetic fixtures, owned application server, private credentials and generated artifacts were removed. No production database write was made. [Sanitized retrospective evidence](evidence/snapshot-recovery-retrospective-20261010.json) records the results and limits.

The released production build, backed by the disposable hosted database, passed controlled 202 polling, 429 recovery with an observed 8.015-second delay for `Retry-After: 8`, and 409 conflict review. Snapshot failures produced zero library mutations; the rejected conflict produced one attempted mutation and no automatic replay after refresh. Two focused unit cases for concurrent deletion and account reset also passed; they are not hosted concurrency proof. The controlled responses were injected in the browser, so they do not identify the cause of the earlier live snapshot error or reproduce the historical recurring conflict. Read-only production Settings inspection still found five existing rejected journal entries displayed as Needs review; no Apply, Discard, or Retry action was taken on real reading data.

The release-process correction merged in [PR #268](https://github.com/Jseow008/ThePlayBook/pull/268): a direct-deployment request cannot silently waive this gate. This retrospective evidence is prepared on branch `codex/snapshot-retrospective-evidence` in managed worktree `/Users/j/.codex/worktrees/retrospective-hosted-verification/Lifebook`, based on `origin/main` `17d02b82`; no application code or migration changed. Next action: publish this evidence in a scoped PR, then validate telemetry coverage and the previously bounded Search outcome before selecting any rendering change. Keep the historical recurring conflict open until new evidence resolves it. No rendering change or Search speed claim is part of this run.

## Save recovery checkpoint — 8 October 2026

Branch `codex/snapshot-recovery`, managed worktree `/Users/j/.codex/worktrees/snapshot-recovery/Lifebook`, based on `origin/main` `dfb9c37b`. Focused implementation commit `784c92cc` is in [PR #267](https://github.com/Jseow008/ThePlayBook/pull/267), open for review. No migration or production database write is included.

Before the single production Retry, the browser held five rejected changes awaiting review and zero pending changes. Retry returned a ready snapshot (201); no save request followed, and the five journal entries were unchanged. The existing Disney book reopened at 1 of 11 sections (library revision 38). The earlier failure's cause remains unknown; rate limiting was not demonstrated. The historical conflict remains open for separate evidence.

The candidate handles a 202 by checking the same snapshot, honors `Retry-After` for 429, preserves local progress through failures, labels server-confirmed versus pending or rejected work, and shows last-known Browse progress. Rejected changes stay review-only; an older rejected change cannot be applied while a newer one for the same item remains unresolved. A signed-in local run recovered the 1/11 record and the new snapshot-status GET returned ready (200). Later local 429 reproduced the intended reader and Browse fallback: the 1/11 copy and resume link remained visible, labeled last-known, with the retry time. Focused tests, lint, typecheck, and build passed. At 390px, mobile Browse had no document overflow; the repository Playwright route check stopped on local CSP/Insights console errors after its layout assertions, so that command is not counted as passing. No product failure was found in that mobile observation.

Release update, 9 October: the owner explicitly requested direct production release without creating a temporary Supabase project. No migration or production `db push` is involved. PR #267 is published; its GitHub file list matches the intended scope and `PR scope` passed. Its first `validate` run failed because component tests still expected the old recovery wording and used incomplete conflict fixtures. The tests have been corrected locally; next action is to pass local checks, push the correction, inspect PR scope again, enable squash auto-merge, then verify the live 1/11 journey. Keep the historical conflict open.

**Reconciled 1 October 2026:** core capture/search/evidence/citation/export work is shipped, but neither all 32 findings nor the complete first-load performance objective is closed. The selector-only Luna release (#217, `e9276438`) passed the frozen quality evaluation and one production smoke; the response took about 11.8 seconds in that browser sample. This establishes functioning, cheaper retrieval, not a general latency target. Factual wait feedback (#218, `23bdaf05`) is merged; production deployment verification is pending. See the [latest checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#luna-production-rollout-and-factual-wait-feedback--1-october-2026).

## CI Stage 1 — 4 October 2026

Implementation `395551e8` on `codex/ci-stage-one`, workspace `/Users/j/Desktop/Lifebook`: conservative PR verification tiers, broader explicit docs allowlist, and nightly six-viewport browser reporting. Production database gates are unchanged; shared application code remains fully checked. The [verification table](OPS.md#2-testing-and-verification) is the operating reference.

Evidence: 57 focused classifier/workflow/report tests passed; targeted ESLint and diff whitespace checks passed. No failed implementation attempts or pending product decisions. Full hosted CI and the first scheduled browser run remain unverified locally; missing browser fixtures are reported as skipped coverage. Next action: publish the focused PR, verify PR scope, enable squash auto-merge, and let required GitHub checks gate merging in the background. Do not claim measured time savings yet. One agent; external model usage and comparative CI timing were not measured.

## What remains before claiming completion

- **First-load experience:** #201 removed external CSS from the initial rendering path in measured cases. Browse image delivery, Home font arrival and early interaction readiness still need a bounded, matched comparison. The current follow-up reduces unnecessary initial script/image bytes without changing typography or layout. No global performance claim or further model experiment is part of this work.
- **AI wait:** #202 removed the application/database regional mismatch. Provider work still dominates the measured request; quality-qualified Luna and factual progress do not establish that latency is fully resolved.
- **Original acceptance work:** #7 live-list completeness, #11 broader deletion policy, #19 publishing/index readiness, #29 retrieval-outcome measurement, and #30–32 current Auth/recovery sign-off, restoration proof and alert acknowledgement/ownership remain open in the [32-row register](PHASE_1_TRUSTWORTHY_RETRIEVAL_CONTRACT.md#5-finding-register). Reconcile existing evidence before writing code or repeating tests; an unclosed acceptance row is not proof that its implementation is missing.
- **Capacity #28:** bounded production acceptance is recorded in [the checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#authorized-ai-confirmation--30-september-2026). It remains open at the owner's request; no further broad load test is currently planned.
- **Accepted/deferred scope:** #27 was closed with an explicitly accepted VoiceOver speech-verification gap. Comparative product validation (#1), experiments #14–16, broader publishing/provenance #17 and full revision history #18 remain deferred with their existing triggers.

Next order: verify the #218 rollout, finish the bounded first-load follow-up, then reconcile the outstanding original acceptance items in dependency order. Existing production quotas remain $5/day global including $1/day shared guest allowance. No recurring verification timers are enabled.

## Implemented on main

The [README](../README.md#what-ships-today) lists the product surfaces; [architecture](ARCHITECTURE.md) describes their boundaries. The following recent deliveries are verified in repository history:

| Delivery | Merge evidence | Boundary |
| --- | --- | --- |
| Account library access and verified hydration | [#137](https://github.com/Jseow008/ThePlayBook/pull/137), `faa7353` | Foundation for finding #7; export verification does not independently close every live-list or synchronization requirement. |
| Stale library write protection | [#162](https://github.com/Jseow008/ThePlayBook/pull/162), `e3182888` | Finding #8: exact account revision/reset checks prevent stale bookmark resurrection; explicit refresh after conflict. Recovery is delivered separately in #164. |
| Durable library recovery | [#164](https://github.com/Jseow008/ThePlayBook/pull/164), `d17d8c4d` | Finding #9 for bookmarks/progress: durable account-bound intents, idempotent retries, explicit guest import, and visible conflict recovery. No new offline note/reflection editor. |
| Atomic authenticated AI quotas | [#166](https://github.com/Jseow008/ThePlayBook/pull/166), `00c0471e` | Finding #20: concurrent requests share atomic admission before provider dispatch; counts attempts, not successful answers. |
| Trusted AI identity and burst limits | [#168](https://github.com/Jseow008/ThePlayBook/pull/168), `450fb879` | Finding #21: verified-account limits, trusted/canonical network identity, shared abuse guard and fail-closed backend handling. Hosted and production proof in the [checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#finding-21-implementation-checkpoint--27-september-2026). |
| Shared AI spending admission | [#170](https://github.com/Jseow008/ThePlayBook/pull/170), `c82a704c` | Finding #22: global/guest admission, conservative reservations, measured settlement and kill switch for three interactive AI routes. Background/admin work is excluded. |
| Complete account export | [#138](https://github.com/Jseow008/ThePlayBook/pull/138), `c6847bb` | Finding #10 delivery; one verified cross-collection snapshot. |
| Separate export allowance, progress, refresh-safe delivery, and resume | [#139](https://github.com/Jseow008/ThePlayBook/pull/139), [#140](https://github.com/Jseow008/ThePlayBook/pull/140), [#141](https://github.com/Jseow008/ThePlayBook/pull/141), [#142](https://github.com/Jseow008/ThePlayBook/pull/142) | Resume reuses a valid server snapshot; the browser retains an opaque reference, not exported account data. |
| Catalog and Notes search | [#145](https://github.com/Jseow008/ThePlayBook/pull/145), `7f479ce` | Findings #2/#12/#13: server search before pagination, lexical ranking/snippets, and distinct errors. This is separate from generative personal retrieval. |
| Account-state/function ACL repairs | [#143](https://github.com/Jseow008/ThePlayBook/pull/143), [#146](https://github.com/Jseow008/ThePlayBook/pull/146) | Repairs are recorded deliveries, not proof against future ACL drift. |
| CI efficiency | [#148](https://github.com/Jseow008/ThePlayBook/pull/148), `6bfdb99` | Scope-aware verification and cancellation of superseded PR checks; required release gates remain. |
| Typed personal retrieval and evidence extracts | [#153](https://github.com/Jseow008/ThePlayBook/pull/153), `d159c6f8` | Findings #3/#4/#6 delivery; matched responses use attributed extracts. Broader synthesis remains deferred; validated citation navigation shipped separately in #158. |
| Validated citations and exact-passage views | [#158](https://github.com/Jseow008/ThePlayBook/pull/158), `610724e2` | Finding #5 delivery; live ownership/session rechecks and explicit changed/withdrawn/unavailable states. Secondary reader link is general, not a historical reader offset. |
| Database-native snapshot maintenance | Reviewed [#154](https://github.com/Jseow008/ThePlayBook/pull/154), shipped in #153 | Private hourly Supabase Cron replaces the failing HTTP worker; #154 is closed as superseded. |
| Replayable deployed book identity schema | [#155](https://github.com/Jseow008/ThePlayBook/pull/155), `7ff1dd98` | Records existing production ISBN/identity definitions and grants; preserves publishing compatibility. |

Earlier export/resume handoffs reported production smoke success. The current release verification below does not rerun every earlier workstream; confirm the deployed commit and environment when making a new operational decision.

## Current retrieval release

PR #153 shipped typed highlights, notes and reflections with attributed evidence extracts. The historical generated-answer candidate failed grounding (86/90); it remains evidence against releasing broader synthesis. All 90 replacement extract responses were independently reviewed. That historical evaluation retained three known irrelevant selections as failures. The later #217 Luna selector evaluation passed all 56 cases across three runs (168 independent calls); the previous failed experiments remain recorded. See [qualification evidence](PHASE_1_PERSONAL_RETRIEVAL.md#luna-correction-qualifies-for-application-rollout--1-october-2026).

The combined release passed a data-less hosted 105-migration replay, matching production schema/type contracts, six security checks, targeted database behavior tests, and all seven application smoke checks. All three reviewed migrations are applied; the follow-up production dry-run is clean and 46 existing captures are indexed and ready. The candidate's hourly Cron tick and a manual production maintenance run succeeded. A 26 September read-only production audit also recorded three successful hourly snapshot-maintenance Cron executions and a successful scheduled personal-evidence worker run.

Vercel deployed `d159c6f8`. Live authenticated empty-scope retrieval returned 200 and the same session returned 401 after actual revocation; the temporary account was removed. The index worker's production-credential GitHub dispatch passed. Health and Browse returned 200. Details and retained evidence: [personal retrieval checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#production-release-continuation--26-september-2026). The hosted branch, credentials and isolated services were removed.

## Citation production closeout — 26 September 2026

GitHub reports successful production deployments of #158 (`610724e2`) and the
current main (`820fe7b7`). One temporary ordinary account saved a synthetic note
against an existing public source; the live worker indexed it, Notes returned its
exact text and a server-issued reference, and the deployed resolver returned the
matching passage. After capture deletion the same reference returned unavailable
without an excerpt; after real session revocation it returned 401. The passage
page returned 200. All temporary account/capture data was removed; existing
personal data and public content were unchanged.

[Sanitized production evidence](../tests/fixtures/retrieval/evidence/citation-production-20260926.json)
records each check. This HTTP journey supplements #158's Chromium/WebKit checks;
it does not replace a screen-reader audit or the complete later-session/export
journey. Search/model evaluation was unchanged and not rerun.

## Deferred and separately open

- Core retrieval implementations through #5 are shipped. Remaining acceptance boundaries for #7 stay explicit in the register; #27 is closed by owner acceptance of its documented VoiceOver verification gap; broader synthesis and full editorial revision history remain deferred.
- AI safeguards #20–#24 are shipped within their recorded scope. Remaining operational proof, and later product experiments retain their acceptance obligations in the [32-finding register](PHASE_1_TRUSTWORTHY_RETRIEVAL_CONTRACT.md#5-finding-register).
- The account-deletion/revision-trigger defect is repaired in production by `20260926150259_account_deletion_library_revision.sql` ([#161](https://github.com/Jseow008/ThePlayBook/pull/161)). Real hosted and production Auth deletion proofs pass; full durability acceptance remains separate. See [release evidence](../tests/fixtures/retrieval/evidence/account-deletion-release-20260926.json).

## Latest completion: mutation boundaries (#23)

The [inventory and correction plan](PHASE_1_PERSONAL_RETRIEVAL.md#finding-23-mutation-boundary-inventory--27-september-2026) covers ordinary account writes and records the separately controlled admin, worker, Auth and read surfaces. Library/capture admission shipped in [#174](https://github.com/Jseow008/ThePlayBook/pull/174), `e8e93d70`. Remaining feedback, votes, preferences/profile, activity and legacy usage corrections merged in [#176](https://github.com/Jseow008/ThePlayBook/pull/176), `a7cc3271`; production migration, parity, security checks and authenticated application smoke passed. This build passed production verification; #23 is complete for the recorded ordinary-account inventory. The [release checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#finding-23-remaining-write-boundaries--27-september-2026) records hosted/runtime evidence and temporary-project cleanup. The wider audit remains open.

## Latest verified release: graceful chat failures (#24)

[#178](https://github.com/Jseow008/ThePlayBook/pull/178) added bounded deadlines and explicit incomplete-answer recovery. Its production request-adapter failure was rolled back; [#179](https://github.com/Jseow008/ThePlayBook/pull/179), `ca30f92f`, corrects the runtime request handling and passes required CI plus real preview HTTP probes. Corrected production deployment and live HTTP smoke passed on 27 September, including a real completed public-source chat response. #24 is complete within its recorded interactive failure scope. See the [release checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#finding-24-graceful-chat-failures--27-september-2026). The combined #26 proof is recorded below.

## Combined journey proof (#26) — 27 September 2026

The unchanged application at `da8d62c2` passed the complete ordinary-user journey
in a local production build: bookmark/reflection capture, sign out and fresh OTP
login, real indexing/retrieval, opening the exact cited passage, and Settings export
reconciliation. Both captures appear exactly once; all 11 export collections were
verified. The reusable runner fails on missing prerequisites or stages and verifies
fixture/server cleanup. This closes the recorded #26 fixture; it is not a new
production deployment, email-delivery test or broad retrieval-quality benchmark.
[Evidence and run history](PHASE_1_PERSONAL_RETRIEVAL.md#26-combined-journey--verified-27-september-2026).
Next acceptance gap: #28 capacity verification; analytics and operational readiness
retain separate open entries in the register.

## Accessibility closeout (#27) — 28 September 2026

[#182](https://github.com/Jseow008/ThePlayBook/pull/182) merged as `8c1ad354` after
required checks passed. It fixes reflection labeling, Notes response announcements
and export progress semantics. The owner explicitly accepted the unavailable actual
VoiceOver verification and requested closure. **#27 is closed by that decision;
spoken-output testing did not pass or complete.** The [evidence record](evidence/screen-reader-verification-20260928.md)
retains the limitation and unexecuted checklist. This records the merge, not a new
production deployment verification. Local main is updated.

## Updating this page

Record a delivery with its PR/commit and scope. Mark production verification separately with dated evidence. Use the existing workstream document for detailed checkpoints rather than adding transcript-sized logs here. The old [docs/AGENT.md](AGENT.md) path is a compatibility pointer; agent instructions live only in root [AGENTS.md](../AGENTS.md).


## Readiness reconciliation — 1 October 2026

Rechecked the32-finding register against `origin/main` at05e444a0 and retained
release evidence. Snapshot maintenance is already repaired (#153/#160), not a new
repair task: read-only production verification at14:18UTC found24 hourly successes,
zero failures in24h and zero overdue snapshot/lease/terminal-operation counts.
[Sanitized evidence from 1 October](evidence/snapshot-maintenance-status-20261001.json).
No production records or settings changed. #32 still needs alert acknowledgement
and ownership proof; healthy scheduling alone cannot close it.

PR #226 has since merged as `3d237397`. It records a documentation-only
closeout; its performance targets remain unresolved. The remaining scope is
summarized in the [register](PHASE_1_TRUSTWORTHY_RETRIEVAL_CONTRACT.md#reconciled-next-work--1-october-2026).

Next priority: #30–32 operational evidence—read-only Auth/recovery review and alert
ownership inventory before planning a scoped restore drill. #7/#11/#19/#29 and
explicitly deferred product/history findings retain their separate obligations.
#28 remains open by instruction. No recurring timers or new benchmark is needed.

Preparation context: this reconciliation started on
`codex/readiness-reconciliation` at05e444a0. Only STATUS, the existing register
and the sanitized maintenance evidence are in scope. The initially guessed old
workflow filename returned404; workflow listing
and the deployed cron migration established the replacement, then live SQL verified
its health. No user data or credentials were read into the record.


## Content replacement continuity — 22 October 2026

`codex/content-continuity` preserves missing-summary records in all three Library lists and adds admin preview/confirmation, durable old-link replacement notices, immutable original editions and database deletion protection. Local replay, runtime preservation/ACL proofs, the full unit suite, production build, and desktop/mobile production-browser journey pass. This is a release candidate, not a production deployment. Hosted disposable verification, production dry-run and migration authorization remain outstanding; the existing two-reader recovery needs source/kept IDs and backup identification. See [the continuity checkpoint](CONTENT_CONTINUITY.md).


### #274 review corrections — 22 October 2026

The archived-only series deletion, original-reflection recovery link and unavailable-list controls reported at `8fb698ac` are corrected. Fresh focused component/API and full-schema local database proofs pass (54 tests), as do the production build, permission audits and the extended desktop/mobile browser journey. Existing archive protections and reader state remain intact. The [continuity checkpoint](CONTENT_CONTINUITY.md#review-corrections--22-october-2026) distinguishes this evidence from the initial candidate and retains the hosted verification/release hold.


## Story-image design and safe replacement — 16 November 2026

Branch `codex/story-image-design-current`, worktree `/Users/j/.codex/workspaces/netflux-story-image-design`, fresh main345dec3d includes merged#376. Its cache files do not overlap; no stacked PR needed. Implemented approved story-jpeg-v3 design with original fonts/dark style, Book/Podcast summary label,540×810 cover, complete sample titles and Read the summary footer. Existing Share UI and30/minute cross-title limit unchanged.

Cleanup now requires latest matching verified content, completed version record and reachable uploaded replacement before deleting older JPEG versions; rechecks current content and preserves newer in-flight uploads. On-demand route, publication worker and future backfill use this guarded policy; future backfill cleanup defaults on. Upload/completion failures never trigger deletion; cleanup failure does not prevent returning the rendered JPEG. Failures may retain old images until a later cleanup.

Local24 API/storage/renderer tests and11 Share UI tests passed, full lint/ratchets passed, final types passed, normal production build with7 Sharp traces/critical CSS passed. Actual rendered short/long/fallback JPEGs inspected; long title retains Purpose. Initial non-null callback type error corrected; initial symlinked-dependency Turbopack failure fixed by cloning dependency files locally, no manifest/config change. One agent; no provider calls; exact tokens/elapsed unavailable. Sanitized evidence: [design verification](evidence/story-image-design-20261116.json).

No production writes, migration, catalog backfill or schedule activation. GitHub worker state remains disabled_manually. Release hold: docs/OPS.md§2.2 requires disposable hosted upload/replacement/delete lifecycle checks for mutation-path changes even without migrations. Supabase quotes$10/month in Jseow008, no prorated total. Not approved or created in this task. Publish PR with auto-merge OFF; required CI/security must pass and hosted gate (or owner's explicit scoped exception) must be resolved before release. Exact next action: inspect published PR file scope, report local results/CI state and present this concrete hosted approval decision. Existing investigation-only worktree edits left intact.


## Uniform story background and full credits — 16 November 2026

Branch codex/story-charcoal-full-credits, worktree /Users/j/.codex/workspaces/netflux-story-charcoal, fresh mainc1fb702e includes merged/released#377. Owner approved uniform charcoal and full author/guest credits only. Renderer now uses#111113 instead of large background gradients, preserves full credit with existing36px wrapping, and bumps template tostory-jpeg-v4. Footer Read the summary · netflux.blog, existing metadata/fonts/title/cover dimensions/shadow/JPEG settings unchanged. No frontend, storage/queue/cleanup/route/schema changes.

33 focused renderer/route/storage/worker/Share tests passed; pixel-level JPEG regression sees one uniform lower-margin RGB value, and full-credit render differs from the former truncated result. Actual exported short/long/109-character-credit JPEGs inspected: all names visible, longest wraps3lines, metadata/footer unobscured. Six desktop1440/responsive390 local exported-image fit checks passed. Full lint/ratchets, typecheck and normal production build (7 Sharp traces/critical CSS) passed. No new failed implementation attempts.

Parent#377 completed disposable hosted mutation verification and synthetic production release checks; full sanitized evidence is inline in its PR body. Reuse only unchanged storage/queue/processor/public route/backfill behavior with recorded SHA256 hashes; this renderer-only change adds no database-facing mutation behavior and requires no new paid project/migration. New assets still need final candidate CI/security and later deployed verification. Worker remains disabled_manually; no backlog/pre-generation or production writes. Local renders fetched existing public covers only; no model calls. Physical phone/Safari/native OS sharing/social recompression unverified.

Evidence: [charcoal and credit verification](evidence/story-charcoal-full-credits-20261116.json). Exact next action: finish normal build, inspect/publish four-file PR scope, require PR scope/validate/security, enable protected squash auto-merge after scope passes, and do not wait for long-running CI. No direct-main push or deployment in this task.


## Remove disabled story-image schedule — 16 November 2026

Owner authorized deleting the scheduled GitHub workflow only. Branch codex/remove-story-image-schedule, worktree /Users/j/.codex/workspaces/netflux-remove-story-schedule, fresh main4e43d062 includes#378. Deleted .github/workflows/process-story-images.yml, removing its ten-minute timer and GitHub workflow_dispatch wrapper. Kept both GET/POST manual recovery endpoints, publishing-time queue/processor, backfill script, on-demand Share fallback, shared CRON_SECRET and all other workflows unchanged. GitHub workflow was already disabled_manually. No database/schema/Storage mutation, backlog/pre-generation, application code change or paid resources.

Validation: diff/whitespace checks; exact runtime paths match main; remaining create/update/bulk generation callers and manual recovery/backfill/Share paths verified present. Only other schedule-path reference is a dated historical audit, not active operational configuration. No new tests or full application rebuild warranted for this workflow deletion; required hosted CI/security still gate merge. One agent; no provider calls; token/precise elapsed usage unavailable.

Exact next action: publish narrow two-file PR, verify scope and active main gates, enable protected squash auto-merge after PR scope passes, then exit without waiting for full CI.


## Landing first-screen library — 16 November 2026 (Singapore)

Worktree `/Users/j/Desktop/Lifebook-landing-first-screen`, branch `codex/landing-first-screen`, freshly fetched base `ece66d06` (#379), implementation `b17b1df2`. Independent of open #381: that PR changes content link-preview metadata/tests; this change does not depend on or include it. The original checkout and its unrelated uncommitted work remain untouched.

User approved the headline-only hero, moving the complete existing library immediately below it, and optimizing typography/shades for desktop and mobile. Implemented route-scoped self-hosted Instrument Serif for the hero, fluid heading sizing, tighter spacing, subdued charcoal/gold backgrounds, then library → Explore/Capture/Retrieve → final CTA. Library copy, filters, card dimensions/artwork/links, carousel/drag/native touch/reduced-motion behavior, header and final signup action retain their contracts. Removed the former dynamic-loading placeholder boundary and disabled library entrance hiding so actual server-rendered content is visible before hydration.

[Source-bound evidence](evidence/landing-first-screen-20261116.json): 16 focused hero/shell/route/carousel/filter tests passed, zero skips; full lint/policy checks, typecheck and production build including Sharp tracing/critical CSS passed. Final local production-browser run passed at 320×740, 375×667, 390×844, 768×1024, 1024×768 and 1440×900, with real covers in the initial viewport, loaded fonts/images, no document overflow or page errors. Desktop category selection/reset and mobile reduced motion passed. JavaScript-disabled library ancestor/heading visibility passed and screenshot inspected. Final desktop/mobile screenshots are retained in `output/landing/` (not committed). Chromium emulation only; no physical-device/Safari or deployed verification claimed. No database/schema/API/data changes or writes.

Corrections retained: shared dependency symlink failed the first Turbopack build; installed locked dependencies in this worktree, then build passed. Initial mobile gaps left too little of the shelf visible; tightened spacing and tuned type, then reran affected checks. The first no-JavaScript DOM-style check missed a hidden loading boundary; screenshot review caught it, stronger actual-visibility assertions confirmed the final fix. No unresolved local failures or pending product decision. One agent, no delegation/provider generation; Codex usage unavailable.

Release path: ready independent PR, verify exact GitHub file list and history, enable protected squash auto-merge only after PR scope passes. Required validate/Security Validation remain the merge gates; no post-merge monitoring requested. Exact resumption action: query the PR for head `codex/landing-first-screen` and its required checks. If merged, no implementation work remains; if a required check fails, inspect that failure before changing code. Do not repeat database release work for this UI-only change.


### Desktop review follow-up — 16 November 2026

User requested a desktop UX revision for visual review only; no further site-code implementation authorized in this turn. PR #382 remains open at `5f168508`; disabled its previously enabled auto-merge while the design is reconsidered (GitHub confirms autoMergeRequest is null). Source files remain unchanged. Current screenshot is the local built #382 candidate, not a claim that this candidate is deployed.

Explained the duplicate rules: gold-text decorative underline plus hero-section divider. Proposed a continuous intro/library composition: preserve the two-line hero, remove both ornamental rules and the repeated large library title/kicker, retain one functional summaries description, then align topics and Browse all directly above the existing covers. Review-only comparison: `/Users/j/.codex/visualizations/2026/11/16/01a1e492-c1de-7b51-89ae-8eb0d4aa0f9e/netflux-desktop-flow.html`. Actual card artwork and typography reused; no production/site/PR code changes. Existing tests still refer to the original candidate, not this concept. Exact next action: await user's design direction/approval before revising source; do not re-enable auto-merge on the current candidate merely because CI passes.


### Approved continuous desktop/mobile flow — 16 November 2026

User approved implementing the revised visual and updating #382, retaining existing cards/scrolling. Resumed the existing `codex/landing-first-screen` worktree; rebased its owned commits onto latest main `e2bd4e4f` after #381 merged, with no application conflict. Revised implementation `35e0e809` supersedes the paused design review above. Rebase preserves earlier source changes; old commit IDs above describe historical candidates only.

Removed both decorative hero rules and the repeated visible library title/kicker. Retained accessible library heading/landmark. One concise summaries description now connects the two-line hero to a single topics/Browse toolbar and original cards. Unified the landing-only charcoal background, refined headline sizing and spacing, and retained a scrollable topic track with a persistent Browse link on mobile. Compact landscape treatment keeps cards discoverable in short windows. Header, final CTA, category request/cache/error logic and Preview destinations remain unchanged.

[Final source-bound evidence](evidence/landing-continuous-flow-20261116.json): 16 focused tests, lint/policy checks, typecheck and production build with Sharp tracing/critical CSS passed. Production browser checks passed at 320×568, 375×667, 390×844, 844×390, 768×1024, 1024×768 and 1440×900. Full desktop cards fit the initial viewport; mobile cards start around315–324px. Covers/fonts load without page errors or document overflow. Actual desktop mouse drag, native phone touch swipe, mobile/desktop category selection/reset, reduced-motion autoplay stop and no-JavaScript summary/Browse/library visibility passed. Screenshots inspected and retained under `output/landing-revised/`. Browser probe corrected to distinguish native inertia from autoplay; no product change was needed. Card-rendering and entire scrolling implementation ranges exactly match origin/main by SHA-256. No new unit-test scaffolding or API/database changes.

Next/release: update the existing ready #382 title/body and candidate with an exact lease on its previous owned head `5f16850830736f88aea3a3deb45e722496203c69`; inspect history/local diff and GitHub file list, then re-enable protected squash auto-merge only after new-head PR scope passes. Required validate/Security Validation remain merge gates. No further design decision or local blocker. On resumption query #382 and its required checks; if merged no implementation work remains, if a required check fails inspect it first. One agent, no delegation or paid-provider generation. Codex usage unavailable; no post-merge deployment monitoring requested.


### PR #382 status inspection — 17 November 2026 (Singapore)

Read-only release inspection requested. #382 remains OPEN at `a8e95690db119995667a217ddb07bf05d1bd5db8`, mergedAt/mergeCommit null. Required validate failed in E2E on run43890446107/job133380068632 at2026-11-16T15:48:29Z (16November23:48Singapore). Security Validation, PR scope, Catalog Search Evidence and Vercel preview passed. E2E summary:24failed/233passed/7flaky/132skipped. The24failures are the same four landing/analytics/responsive tests across six viewports; inspected logs and test source still require the removed Explore a Summary hero link. Earlier focused local verification missed updating these existing E2E expectations. No product-code change, test rerun, merge or deployment performed during this status request.

Latest listed READY production deployment is `dpl_J5nKNmWyVkRXZg7WUT9aTuCp7s1X`, main commit `bf81ee0c0e8e72aa425f9112b2a14e867f6e4c8b` (#380), not #382. Exact next action for authorized repair: update the existing E2E landing and analytics navigation expectations to the approved Browse all path, preserve assertions for navigation/analytics/overflow and scrolling, run the small affected browser set before full CI, update #382 evidence/scope and let required gates determine merge. Do not describe preview readiness as production release. Source worktree remains unchanged; this local checkpoint is not pushed.


### Browse all E2E repair — 17 November 2026 (Singapore)

User explicitly authorized updating the stale browser tests, rerunning validation, and updating #382. Existing worktree/branch retained; aligned owned PR commits with latest main `bf81ee0c` (#380), with no source conflict. Test fix `90b74e836128e5e319a87a48cc66d46658ed1640` changes only `tests/e2e/home.spec.ts`, `tests/e2e/analytics.spec.ts`, and `tests/e2e/responsive-surfaces-public.spec.ts`. Library navigation is scoped to the accessible Explore the library region and exact Browse all link. Retained hero animation readability, signup path/visibility, actual browse navigation, exactly-once pageviews, same-origin ingestion/CSP, overflow and carousel assertions. No timeouts/retries relaxed, tests skipped, or application/card/scrolling changes made for this repair.

[Source-bound repair evidence](evidence/landing-browse-all-e2e-20261117.json): desktop development sample4/4 passed in19.6s, then all24formerly failing cases passed on six projects in43.0s, one worker, retries0/skips0/flaky0. Typecheck, targeted ESLint with zero warnings, whitespace checks passed. Same CI Playwright development-server settings, anonymous read-only hosted catalog and dummy/intercepted analytics. Prior landing code evidence remains valid: no landing source change in this repair. Physical-device/Safari/full hosted CI results are not inferred from this local matrix. No unsuccessful local attempts in this repair.

Full required validation must rerun on the new candidate through the PR push, rather than rerunning old failing commit `a8e95690`. Auto-merge temporarily disabled while preparing this update. Next: push exact-lease update to #382, inspect GitHub file list and new-head PR scope, then re-enable protected squash auto-merge. Required validate/Security Validation run in the background. On resumption query #382/new required checks; investigate an actual failed gate before further changes. No pending product decision or local blocker. One agent/no delegation or paid generation; Codex usage unavailable. No deployment monitoring requested.


## Disputed Picomatch audit finding — 18 November 2026

Worktree /Users/j/.codex/worktrees/picomatch-security-fix/Lifebook, branch codex/picomatch-security-fix, fresh origin/main base 7f4a3254. The owner asked to investigate/fix Security Validation blocking category PR #383, then supplied the Snyk revocation and directed a temporary advisory exception or local patch. Snyk's current advisory explicitly records revocation and the maintainer dispute; GitHub/npm still report GHSA-fc5q-39xc-vjpf against all releases through 4.0.7. The production transitive nodes are Picomatch 4.0.4 beneath Rollup CommonJS 28.0.1 and pluginutils 5.4.0, via Sentry 10.75.2. Reviewed source uses configuration-defined build filters; no application source calls accept user-supplied glob patterns.

The fix runs the normal production npm audit with the high threshold, then evaluates a single path/version-bound advisory exception expiring 2026-12-02T00:00:00Z. It traces inherited findings to original advisories and fails on other high/critical sources, critical escalation, path or reviewed-version drift, invalid/unavailable scanner output, or expiry. No dependency versions, package lock, required checks, or application/database behavior are changed. No database operation is needed; the previously approved 522-item production mapping must not be re-applied.

Local evidence: real production audit passes with one explicitly reported temporary exception; 228 security tests pass, including 19 policy/CLI cases; full lint and typecheck pass. Prototype investigation first tried a pinned in-repo parser patch: its small attack samples and all 1983 upstream tests passed, but local override resolution required extra handling. The fork was discarded after the owner's revocation evidence supported the smaller exception. A first Node-environment unit test conflicted with repository browser setup and was corrected to the standard environment. One existing structural security test expected the old command and was updated after the full security suite exposed it. Package versions and lockfile are back to the baseline. Single agent; no application-provider benchmark calls.

Exact next action: commit/push this scoped change, inspect/open its PR, enable squash auto-merge after PR scope passes, and follow required checks. Once it merges, update category PR #383 from origin/main, preserve its local STATUS checkpoint, re-inspect scope, and let the required security/validation checks gate its already-authorized release. No additional owner approval is pending for the requested exception approach.


Security-policy checkpoint: commit 49b589a23b4c899b380c7ef87773bf6c1b77934b, PR #385 (https://github.com/Jseow008/ThePlayBook/pull/385). GitHub file list and local ancestry were verified; PR scope passed and squash auto-merge is enabled. Security Validation run 44278826194 and validate run 44278825798 are running. Exact next action is follow their required results, diagnose any real failure, then after #385 merges fetch main and refresh category PR #383. Category worktree /Users/j/.codex/worktrees/final-category-mapping/Lifebook has an uncommitted STATUS-only handoff continuation that must be preserved before rebasing. Its implementation head is c324b6cf. No database mapping operation should be repeated. The accepted hosted exception for the category release remains recorded in #383.


Follow-up review tightened critical-severity handling before merge: duplicate advisory records retain critical entries, and a critical package finding must have an equally severe source. Two specific regression cases pass. The final affected security suite is 230 tests, including 21 audit-policy/CLI cases; production audit, typecheck, and targeted lint pass. This supersedes the earlier local test count. The required CI audit step passed on the first policy commit, but the follow-up source/test change requires a fresh gated run.


## Final 19-category implementation — 18 November 2026

Worktree `/Users/j/.codex/worktrees/final-category-mapping/Lifebook`, branch `codex/final-19-category-mapping`, based on freshly fetched origin/main. Adds Religion & Spirituality to Search/admin publishing while retaining Christianity. Historical Christian normalization now points to Christianity. Search cache keys advance for the category rollout. The approved category-only SQL transaction targets 20 exact published identities, supports retries, checks protected metadata, and validates the approved 522-item totals. There is no schema migration or migration-history update.

Evidence in `docs/evidence/category-mapping-20261118.json` records 19 targeted tests, lint/typecheck/build, desktop/mobile Search controls and real search results, a seven-case synthetic PostgreSQL 17.6 transaction proof, production SELECT-only plan reconciliation, and an owner-only checksummed backup of the 20 affected rows. Production still has 21 Christianity records and zero Religion & Spirituality records. The proposed mapping makes Religion & Spirituality 3 while retaining Christianity 21. The complete hosted verification gate has not run. Owner requested proceeding without a temporary hosted project. Pending explicit exception acceptance for the stated production-only trigger/index/application risk must be recorded in the PR before promotion or the data mutation. Exact next action is open the scoped PR with this evidence, then request approval of the exact SQL and the hosted-verification exception. No production write, merge, or deployment has been performed.


### PR #383 production mapping result and release blocker — 18 November 2026

Implementation commit a02fbfb0 on codex/final-19-category-mapping in /Users/j/.codex/worktrees/final-category-mapping/Lifebook. The owner explicitly replied “Accept the exception and apply PR #383” after the exact 20-record SQL and hosted-verification risks were presented. That acceptance was recorded in the PR before production execution. The guarded SQL transaction committed, and separate reads verified all 522 approved assignments, 19 totals, Christianity 21, Religion & Spirituality 3, unchanged non-category metadata on the 20 affected rows, and the three spirituality metadata search documents. The private checksummed backup remains in the owner-only Codex backup directory. No schema migration or db push occurred.

PR scope, preview build, and Catalog Search Evidence passed on a02fbfb0. Full CI validate found three stale SearchPage assertions missed in the first targeted inventory; these are corrected and all 67 affected tests pass locally. Required Security Validation fails on the pre-existing transitive picomatch dependency, GHSA-fc5q-39xc-vjpf. The official advisory lists no patched version; npm latest is affected 4.0.7, and Sentry latest still depends on the same Rollup plugin chain. No package change or audit bypass was made. The production application has not been merged or deployed. Its current picker therefore still lacks Religion & Spirituality even though the database assignments are complete.

Local verification processes/container and copied environment secrets were removed. Hosted verification was skipped under the recorded owner exception. Exact next action is push the SearchPage assertion correction and production evidence, confirm scope, then enable required-check-gated squash auto-merge. The application remains blocked until a separate safe dependency remediation clears Security Validation. Do not rerun the production category update or weaken the security gate.


Final handoff checkpoint: branch codex/final-19-category-mapping, worktree /Users/j/.codex/worktrees/final-category-mapping/Lifebook, implementation head c324b6cf36706b66c537a60658e20395de2a753c. PR #383 file list and ancestry were inspected again, latest PR scope passed, and squash auto-merge was enabled at 09:13:50 UTC. Active main rulesets were verified to require PR scope, validate and Security Validation. Current Security Validation job 134696841418 failed the unchanged picomatch advisory; validate and Catalog Search Evidence were still running at the last check. Auto-merge remains blocked and the application has not deployed. Production data completion is independently verified and must not be re-applied. Exact next action is resolve the separate no-patched-version picomatch dependency audit through the repository's dependency-remediation process, then inspect the remaining required checks before allowing application rollout. This checkpoint is a local STATUS continuation after the evidence commit, deliberately preserving the already-running check inputs.


### Category PR release refresh — 18 November 2026

Security-policy PR #385 merged as 59bb9603 after PR scope, validate, Security Validation, and Catalog Search Evidence all passed. Category branch codex/final-19-category-mapping now incorporates that main commit. The STATUS-only append conflict was resolved by preserving both task histories and the saved local continuation. No application code or database mapping conflict occurred. The original hosted verification exception remains approved in PR #383; the production SQL is already applied and must not be repeated. Exact next action is push this main refresh after local integration checks, inspect scope, then follow PR #383's required checks to merge.

Local integration verification after merging security-policy main passes the production audit, all 88 focused category/security-policy tests, and typecheck. The category code and approved SQL mapping are unchanged.


## Homepage shelf polish and card activation — 18 November 2026

User approved Suggested desktop/mobile homepage and card-click repair, preserving existing cards and scrolling, and explicitly excluded all How it works changes. Independent managed worktree `/Users/j/.codex/worktrees/homepage-shelf-polish/Lifebook`, branch `codex/homepage-shelf-polish`, fresh base `origin/main` 7f4a3254 (#382). Root checkout and old design/research worktree edits remain untouched.

Implemented mobile native Topics select through the original category cache/request/reset logic; visible 44px mobile Sign In/Browse/topic targets; stronger metadata with up to two mobile category-label lines; narrow shelf fades; Pause/Play/Previous/Next on the original moving shelf. Default 40px/sec autoplay, 2s interaction resume, three loop groups, native touch, viewport/reduced-motion handling and non-looping category row remain. Explicit pause survives interaction resume timers. Mouse-down no longer rebases/captures the loop; both start only beyond the existing 6px drag threshold. Real drags suppress mouse click-through, simple clicks/taps and keyboard activation open the original Preview links. Card artwork/dimensions/title treatment, hero/font behavior, workflow images/module and final sections preserved; byte/source checks are recorded in evidence.

[Source-bound verification](evidence/homepage-shelf-polish-20261118.json): 20 focused component tests; 46 applicable browser cases across six projects with 8 platform-only exclusions, after three affected setup failures were rechecked successfully; final keyboard-after-drag cases 2/2 and mobile label containment 2/2 pass. Full lint/policies/ratchets, final touched-file lint, typecheck and normal production build with seven Sharp traces/critical CSS passed. Production-build UI inspected at 1440×900,390×844,320×740 with loaded fonts/covers, original card dimensions, 44px mobile actions, no horizontal document overflow and real topic request/result/reset. Screenshots in thread `homepage-implemented/`. No physical-phone/Safari, authenticated note flow or deployed verification claimed.

Corrections: baseline click failed; capture deferral alone was insufficient, and event tracing identified pointer-down rebase changing the link between down/up. Header class test updated for approved visible sizing; simulated drag mouse click now supplies detail1, preserving detail0 keyboard activation. Initial broad browser run: one cold Browse timeout and two local in-memory cover-rate-limit429 errors; retained these failures and rechecked affected cases after restarting local server, with no assertion/timeout relaxation. Extra local production console guard exposed missing Redis and baseline missing localhost analytics/CSP warnings; used owned Redis/REST containers and a process-trusted local TLS proxy to verify production API/image paths without production rate-limit writes or security changes. One unsupported CSS ESLint input was removed from the command; normal build validates CSS.

No API/database/schema/auth/provider changes, hosted service credentials or production data mutations. Public catalog environment only; production verification uses an isolated local TLS Redis fixture. No paid generation or subagents. Exact tokens and full elapsed time unavailable. Exact next action: commit intended nine-file scope, inspect history/diff, publish ready independent PR, verify GitHub scope and enable protected squash auto-merge only after PR scope passes. Required validate/Security Validation remain merge gates. Stop owned app/TLS/Redis verification resources and preserve screenshots/evidence; no post-merge monitoring requested.


### PR #384 handoff — 18 November 2026

Published ready independent PR https://github.com/Jseow008/ThePlayBook/pull/384 at commit `12e7698b43c996f3052b1efd34668e48870cca27`. GitHub file list matches the intended nine files and branch history contains only the owned change. PR scope passed; protected squash auto-merge enabled. Required validate and Security Validation were running at handoff, so merge/deployment is not claimed. No post-merge monitoring requested.

Owned local app servers3472/3473 and TLS proxy58801 stopped, owned Redis/REST containers and network removed, local TLS private key removed. Other stacks untouched. Browser viewport reset. Screenshots and raw validation logs retained in the thread `homepage-implemented/` directory. This final status update remains local/uncommitted so it does not restart CI. On resumption query #384 and its required gates; if merged, no implementation remains; investigate an actual failed gate before changing code or rerunning checks. How it works and all its images remain explicitly excluded.


### Carousel-control clarification — 18 November 2026

User questioned Play and mobile arrows. Source confirms autoplay defaults on; final screenshot was explicitly manually paused, which explains Play. Recommended mobile correction is native swipe with discreet pause/resume, retaining arrows on desktop; no new UI changes made in this turn. Existing cards, engine, and How it works remain unchanged.

Current #384 remains open/unmerged. PR scope/Catalog Search Evidence/Vercel pass; validate still running when checked. Security Validation failed its production dependency audit (8 reported vulnerabilities, 4 high) through existing Sentry/Rollup glob/minimatch/picomatch dependencies; package manifests/lockfile are absent from this PR scope. Failure log: https://github.com/Jseow008/ThePlayBook/actions/runs/44273547763/job/134695855325. No forced audit fix, dependency changes, or gate bypass attempted. Next action: settle requested control direction, then implement only the agreed refinement; investigate a compatible dependency remediation separately before merge. Branch/commit remain codex/homepage-shelf-polish / 12e7698b43c996f3052b1efd34668e48870cca27. This checkpoint stays local to avoid restarting running validation.


### Approved mobile controls and dependency remediation — 18 November 2026

User authorized control refinement and fixing #384 dependencies, then explicitly chose to keep the security gate and hold merging until an upstream picomatch fix is available. Auto-merge disabled and verified null. Same #384 worktree/branch, current parent commit 12e7698b. Implemented hidden arrows on narrow/coarse-pointer surfaces with matching swipe cue; fine-pointer desktop arrows remain. Original marquee engine/cards and How it works/final sections match parent byte-for-byte. Scoped Sentry bundler glob override14.0.6 brings minimatch11.0.9, resolving moderate advisory chains. Production audit8→4 findings, all remaining high findings derive from picomatch GHSA-fc5q-39xc-vjpf; registry latest4.0.7 still affected. No forced Sentry downgrade, suppression, fork, patch or gate changes.

Current revision evidence: docs/evidence/homepage-controls-dependencies-20261118.json. Clean install, dependency posture, glob/abort smoke, 16 focused component tests, full unit suite2547 pass/324 skip plus34 capacity tests, lint/policies and typecheck pass. Browser48 scheduled:38 initial pass/2 fail/8 platform skips; both affected checks pass after diagnosed environment corrections, yielding40 applicable passes across6 viewport projects. Diagnostic trace proves desktop click sent correct preview RSC immediately but cold dev response was pending at5s; warm route passes unchanged assertion. Tablet image429 resolved on fresh local server. Initial disk ENOSPC interrupted sample; only owned generated build caches removed; initial unconstrained unit run interrupted, bounded4-worker run passed. Screenshots/logs retained in thread homepage-implemented. No physical-device/Safari or deployed verification claimed.

Local app3472 stopped; production build now running after reclaiming owned dev cache. Exact next action: finish build or record disk limitation; finalize source-bound evidence, inspect intended diff/history, commit/push current #384, update PR body with hold and verify hosted preview build. Keep auto-merge disabled; no database/API/schema/auth/provider changes and no production mutation.

Production-mode build passed, including7 Sharp route traces and initial critical CSS. First attempt inherited PLAYWRIGHT_TEST=1 from existing local test settings and compiled into the test folder; trace check expected .next. Corrected with explicit PLAYWRIGHT_TEST=0; no source/check changes. Final local evidence complete. Exact next action: commit the8 intended follow-up files (component, e2e test, manifest/lock, design/dependency/status docs and revision evidence), push #384, verify13-file GitHub total scope and hosted preview build; keep merge held for upstream picomatch.


### #384 follow-up published and held — 18 November 2026

Pushed e6f5bbc7da42292cb181a55d33d60360d30b4601 on codex/homepage-shelf-polish and updated #384 title/description. Two owned commits; inspected origin/main..HEAD history and13 intended files locally and on GitHub. PR scope and hosted Vercel preview build passed for this head. validate, Security Validation and Catalog Search Evidence still running at final query. Local normal production build, lint, typecheck, full unit suite and affected browser rechecks already pass as recorded above. Auto-merge verified null; PR open, no merge/production deployment claimed. Keep merge held per owner until the unpatched picomatch advisory receives an upstream remedy and that remedy is verified. Do not enable auto-merge merely because unrelated checks pass.

Owned app servers are stopped; browser viewport reset; generated browser-test output removed after verification. Normal production artifact remains .next. Screenshots/raw validation logs and audit before/after remain under the thread homepage-implemented directory. This handoff note remains local/uncommitted to avoid a redundant CI run. Exact next action on resumption: inspect #384/current checks and whether upstream picomatch has a patched release; apply only a verified upstream remedy and rerun its affected install/audit/build checks before considering release. No further homepage changes requested.


## PR #384 conflict and security-gate refresh — 18 November 2026

The owner's latest instruction explicitly authorizes resolving #384 conflicts, fixing Security Validation, and enabling auto-merge only once required checks pass. This supersedes the earlier hold-until-upstream-remedy instruction. Continue in /Users/j/.codex/worktrees/homepage-shelf-polish/Lifebook on codex/homepage-shelf-polish, original head e6f5bbc7, using freshly fetched origin/main e57049ae. The only merge conflict was the append-only STATUS history; both branches and the saved local continuation were preserved. The approved homepage source and existing scoped glob14.0.6 override are retained. Main supplies the already-reviewed, expiring Picomatch audit exception and final 19-category taxonomy. No additional advisory suppression or dependency version change is introduced by this refresh. Exact next action is verify the merged dependency tree, production audit, relevant tests/typecheck/lint/build and desktop/mobile controls, then push the resolved PR and wait for all required checks before enabling auto-merge. No production data operation is needed.


Refresh verification complete: 44 focused homepage/security-policy tests, production audit, full lint/policies, typecheck, and normal PLAYWRIGHT_TEST=0 production build pass. Desktop/mobile production-build browser checks pass 7 cases with the existing mobile mouse-drag skip. The local production environment has no Upstash credentials, so media cover requests fail closed; these controls/navigation checks do not establish media-backend health. Source comparisons prove all approved homepage UI/component/CSS and home E2E files match e6f5bbc7 byte-for-byte. The local verification server is being stopped. Exact next action is commit/push the merge, update the PR's superseded hold description, and wait for all required checks before enabling auto-merge as requested. No database write or additional security exception was made.


## Catalog Search iPhone font protection — 18 November 2026

Branch codex/search-safari-font from fresh main4920769c, worktree /Users/j/.codex/workspaces/netflux-search-safari-font. User reports iOS26.6 stops enlarging Search at100% PageZoom; original percentage not supplied (screenshots fit85%, unconfirmed). Existing global iOS max767px rule forces Search18px down to16px. Rule now supports optional --ios-input-font-size above16px floor; Search opts into existing --text-lg token. Other inputs remain16px fallback; no form behavior/layout/navigation/viewport or zoom-reset changes.

74focused tests pass, full lint/ratchets, types, normal build/Sharp7routes/criticalCSS pass. Controlled CSS fixture forces compiled iOS supports condition active in Chrome: baseline Search16/other16/height56; candidate Search18/other16/height56. Actual built Search18px/56px at390and1440;320fits with no document overflow. Synthetic typing/submission preserves query/Book/Business; Clear cleared field, URL update not awaited before cleanup, focused unit tests cover filters. Local placeholder loopback DB unavailable by design: catalog/Browse/sitemap fetch failures expected; no live data or retrieval claim. Existing Sentry/localstorage build warnings remain. No full unit suite rerun beyond focused74; required CI/security pending.

Actual iPhone Safari tap/type/submit/dismiss and pinch-to-zoom on candidate still unverified. CSS simulation and responsive Chrome are not device acceptance. No production changes/paid resources/provider calls. Created browser tab closed/viewport reset. Evidence: [Safari font correction](evidence/search-safari-font-20261118.json). Exact next action: inspect/publish narrow PR, require gates and actual iPhone candidate verification before declaring original issue fixed.

### Library routing correction and AI acceptance — 18 November 2026

Authorized: fix Library routing and testing harness; repeat frozen six-question pilot, run frozen thirty cases only after pilot passes; retain Luna/none and unchanged prompt/model settings; original cumulative API cap US$5. Production deployment remains unchanged. Independent branch `codex/fix-library-evidence-routing` in `/Users/j/.codex/worktrees/fix-library-evidence-routing/Lifebook`, from freshly fetched main `4920769c` (#387, including #386). #344/#347 untouched. Previous evidence preserved in b105 worktree.

Correction recognizes personal-recall question forms and content verbs rather than skipping retrieval because a question names the Library. Regression tests exercise both classification and the actual chat route. Focused local tests passed 78/78; harness tests passed 4/4; typecheck passed. New test harness imports the application's timestamp-based Notes attempt helper, uses correct headers/owner identity, closes settled browser contexts before revoking/deleting fixtures, and has separate pilot/held stages instead of waiting on closed stdin. Test-only provider audit enforces Luna/none and reserves full provider context against a US$5 cumulative cap; unknown usage retains its reservation. Prior upper spend US$0.0058952 included. No paid grader calls.

Fixed questions/expected answers copied unchanged from original plan. Evidence in `output/ai-acceptance-routing-fix/`; candidate and plan hashes in candidate.json. Local candidate server on 127.0.0.1:3418, owned child PID9001, launched by `/tmp/launch-library-routing-candidate.mjs` with credentials kept only in memory and private logs. Pilot harness running; synthetic fixtures tracked by exact IDs in pilot.json. Public source snapshot verified unchanged (20 segments), own four-record indexing completed. No DB schema/settings/public-content writes. Next action: review all six pilot responses/citations and provider audit, bind pass review to candidate/plan hashes only if all pass, then run held cases once; preserve failures, do not tune held-out answers, clean all owned fixtures, stop only owned local server, finish local checks and prepare reviewable PR without merging/deploying.

Pilot qualification: local disk exhaustion interrupted first UI acquisition; 12 rebuildable pack files (934 MiB) from inactive b105 build removed, no source/evidence deleted. Second UI acquisition retained valid Author answer but failed later page navigation before sending next question. Both attempt artifacts and costs retained, own fixtures cleaned. Reassessed after two acquisition failures: final complete pilot used one authenticated browser API session; all six passed semantic/quote/privacy checks, required citations resolved available. Final candidate includes narrowed authorship-only inventory rule to avoid routing topical “which saved books cover…” requests to metadata. Focused tests now79/79. Pilot manual review is hash-bound in pilot-review.json; cumulative conservative cost US$0.01747049. Next: run frozen30 once, no prompt/model tuning or favorable reruns.

AI evaluation completed: final pilot6/6; original30 =25 passed,2 partial (A04 causal speculation,A08 source-scope drift),2 failed (L10 inventory follow-up,N10 quoted-reflection topic loss),1 invalid fixture (N03 highlights-only excludes attached-note capture). N03 separately passed after eligible bare-highlight setup; original verdict retained. First held account hit normal daily20 allowance, preserved429; separate author fixture completedA01–A10. A browser-author acquisition failed to fetch and its full unknown reservation remains; final author cases used authenticated streamed HTTP, same source/payload/model settings. No semantic failures rerun or tuned. Future harness defaults to HTTP and divides held traffic into10-case groups. Cumulative conservative API upper US$0.251657, including all prior/failed/indexing exposure; measured OpenAI US$0.005663. Full local suite2602passed324skipped, capacity34passed, harness5passed, lint/typecheckpassed. Local build not run (disk limitation), CI pending.14 own accounts/session/index/capture cleanup independently verified zero; local server stopped. Evidence report output/ai-acceptance-routing-fix/report.md; tracked summary docs/evidence/library-routing-acceptance-20261118.json. Exact next action: inspect intended diff, commit/push isolated branch, create ready review PR with deployment hold and full failure disclosure; noauto-merge/deploy while current user requests testing only.

Handoff: implementation/evidence commit `2b00ae55f8de7017534664eb6e6b6f08b32d334a`; status-only checkpoint follows on the same isolated branch. Candidate application hash remains `9a88d151efbc4b5f5a72f4dfe69fb02a32bd27f9c817976796c16aa094a4b8c0`; prompts/model files compare byte-for-byte with main. Recorded acquisition window17.6minutes, one agent; Codex usage unavailable. Post-run harness hardening defaults API acquisition to streamed HTTP, verifies audit activity before chat dispatch, and retains reservations for invalid usage; five harness checks and targeted lint pass afterward. Production build remains unrun locally; required CI runs after PR publication. Raw response/audit/screenshot files stay untracked under output; reviewed sanitized evidence is committed. Publish for review with explicit deployment hold; do not auto-merge. Exact next action after publication: report results and leave CI running without monitoring. Owner review of remaining L10/N10 context failures and A04/A08 source-discipline partials is required before planning rollout; no additional model or prompt changes authorized.

### Follow-up context and author source discipline — 18 November 2026

Authorized continuation on top of open #389; model Luna/none and prompt text unchanged; production remains on hold. Branch `codex/fix-chat-followup-grounding` in existing `/Users/j/.codex/worktrees/fix-library-evidence-routing/Lifebook`, intentionally stacked on #389 at `b9b0de7c`; main separately advanced to `d14004d9` (#388). Parent evidence/output files preserved. This branch does not include that independent Search change.

Implementation in progress: recognize singular personal-record references and author inventory follow-ups; inherit only bounded earlier user requests, never assistant assertions. Add pre-generation author evidence admission using the existing selector's unchanged system/assessment prompts, Luna/none, and unchanged author prompt. Unsupported causes receive a short deterministic absence statement; source misses receive a source-bound reply without unrelated advice. Supported author answers add one selector call (latency/guest-provider allowance tradeoff disclosed). Preserve the existing author 20k conversation limit using opt-in selector admission metadata, leaving Library/Notes 2k bounds and provider settings unchanged. First focused test run found one missing phrase “this highlighted passage”; adjusted only the reference recognizer, no paid experiment yet. Typecheck passed on first candidate. Original four failed/partial cases are now development regressions, not held-out proof. Next action: finish focused tests and prompt hash checks, freeze a separate fresh acceptance set, run a small development sample then fresh holdout without tuning or favorable reruns. New evidence directory `output/followup-grounding-20261118/`. Carry forward prior conservative spend US$0.25165652 into the same original US$5 cap; no credentials or test accounts created this turn yet.

Pre-provider verification: focused161/161, typecheck and five acceptance-harness tests passed. Parent author/selector SYSTEM/ASSESSMENT prompt hashes are locked by new tests. Frozen plan now contains six development regressions, eighteen fresh held-out cases and four UI cases with two real prior-turn warmups. No held-out responses viewed and no provider calls made yet. Two local build attempts exposed the existing cross-worktree node_modules link (Turbopack root restriction, then Webpack native Sharp trace mismatch). Reassessed setup: removed only this worktree's symlink, preserving original files, and installed788 packages from the unchanged lockfile with npm ci. Normal production build and full local checks are now running. New API acquisition ledger carries forward US$0.25165652 from all previous work; hard cap remains US$5. Owned launcher `/tmp/launch-followup-grounding-candidate.mjs`, candidate origin127.0.0.1:3418; no live deployment. Next action: confirm ordinary production build/postchecks, run frozen development pilot once via real routes with temporary own records; proceed to fresh18 only after semantic review passes, then validate desktop/narrow real UI conversations. No changes to schema, prompts or production model settings.

### Graceful exit requested — 18 November 2026

User explicitly requested “exit gracefully”; all task work is stopped. Worktree `/Users/j/.codex/worktrees/fix-library-evidence-routing/Lifebook`, branch `codex/fix-chat-followup-grounding`, local implementation commit `ec0944081845bb2178c23d7ce1ed0a1429db629a`, stacked on #389 at `b9b0de7c`. Implementation is committed locally but has NOT been pushed and no child PR has been opened. This status document remains an intentional uncommitted checkpoint; raw evidence stays untracked under `output/followup-grounding-20261118/`. Parent #389 and the live website are unchanged.

Completed evidence: six development cases passed, including both original context failures and both author issues; fresh18 completed with17 passes and one retained failure F-N2 (“Quote the previous note exactly”). Read-only investigation in remaining-note-miss.json confirms the merger topic is retained, so its remaining search/selection cause is not established by response capture alone. Four UI cases passed on1440/390 widths, with two actual preceding user-turn warmups (six actual UI requests); quotes/citations correct and zero page errors. UI submission used keyboard Enter, so touch-tap behavior was not qualified. Luna/none and parent author/selector prompt text are unchanged, enforced by prompt hash tests. No semantic failures rerun or tuned.

Normal production build, Sharp trace checks, critical CSS, lint and typecheck passed after replacing only the worktree's old dependency symlink with npm ci from the unchanged lockfile. Focused161/161 passed; full suite2623 passed/324 skipped/one remaining provenance failure in tests/lib/luna-evidence-provenance.test.ts because Nov14 hosted hashes do not cover the changed code. That historical evidence and its gate were NOT weakened or rewritten. Existing capacity harness34 and acceptance harness5 passed. Earlier failed builds (external dependency root/native trace) and one UI mouse-click timeout are preserved. UI acquisition was reassessed once using keyboard submission and succeeded.

Cleanup complete: all12 task-owned accounts revoked/deleted; independent SQL found zero remaining users, sessions, private evidence index, saved-library rows, reflections and highlights. All harness processes completed and owned local production-build server PID19414 was stopped; final process inspection found no remaining task server or harness. No billable Supabase branch was created. Pending asynchronous approval question quoted US$0.01344/hour plus usage for a temporary hosted verification branch in Jseow008; it remains unanswered and must not trigger work while the user has requested exit. Current cumulative conservative API upper estimate US$0.28187354, including all previous work; original capUS$5. New audit is provider-audit.jsonl with prior upperUS$0.25165652; do not reset either allowance. One agent; Codex token usage unavailable.

Exact next action ONLY after explicit resumption: read this checkpoint and verify branch/commit/evidence; review remaining F-N2 without tuning the finished fresh set, and resolve the user's hosted-verification decision before creating anything billable. If authorized, refresh hosted application provenance without copying production content/users or altering old qualification; then update the current-hash provenance binding honestly, rerun affected checks and publish a labelled stacked PR naming #389. Production remains on hold; no merge/deploy or monitoring is authorized during this exit. No further model or prompt changes authorized.

### Notes follow-up resumption — 19 November 2026

User resumed and authorized fixing the remaining Notes follow-up miss and retesting. Same worktree `/Users/j/.codex/worktrees/fix-library-evidence-routing/Lifebook`, branch `codex/fix-chat-followup-grounding`, resumed from local `ec0944081845bb2178c23d7ce1ed0a1429db629a`. Fetched origin and confirmed parent #389 remains open at `b9b0de7cc603e354a5bd6bac1aa3665ee1c48e34`; no merge/rebase or changes to #344/#347. Luna/none, prompt text, model settings and live deployment unchanged. Hosted infrastructure cost consent is still unanswered; resuming this fix does not approve that separate charge.

One retained diagnostic reproduced F-N2 using the unchanged saved application hash `166386554c234b5284cb62e6b8eb243c6f1ff308ca9173f18a9e3a5a8ef49e3f`. The selector saw the correct merger note, but interpreted “previous” as unproved record identity rather than a conversational pointer and returned not_established. The localized fix resolves only bare quote/repeat/show/give/read/copy commands with previous/earlier singular record references to the bounded prior user-named record kind/topic. Assistant claims, plural/chronological antecedents and explicit date/topic/filter constraints are preserved or rejected for clarification. Raw latest question still controls quotation mode; no prompt instruction strings changed.

Candidate application hash `b55ce66a83cdd69e019f798c891140522a9727c6bf963806447b9ef66c2a8cc3`, frozen plan hash `9072990a67c9b570e1169ae2daffe9458d97f7569e224bdb4ca677940c5a2b2f`. Development6 completed once:5 passed, including the original exact-note miss, exact reflection, filter exclusion, missing-topic clarification and Library author inventory. D-N3 highlighted-passage request failed before selection with no search candidates. A separate three-vector embedding diagnostic found cosine0.534101(original)/0.530083(resolved), both below unchanged0.55 threshold for the stored fixture. This establishes a search-admission limitation for both query forms; no answer rerun, threshold adjustment or favorable rerun was performed. The frozen fresh12 set was NOT run because the six-case development gate failed. Prior17/18 results remain historical, not proof for this changed candidate.

Targeted real UI conversations2/2 passed on390/1440 widths, each with an actual preceding question, exact stored quotes and available citations, zero page errors. Submission used keyboard Enter; touch-tap not qualified. Positive Notes follow-up first text4.9–7.1 seconds. Focused165/165, full unit2632 passed/324 skipped/one known hosted-provenance failure, acceptance harness6/6, capacity34/34, lint/typecheck and normal production build including Sharp/critical CSS passed. Historical Nov14 hosted evidence/gate unchanged; the failing provenance check remains a release blocker, not an accepted waiver. No CI monitoring requested or performed.

Cost accounting correction: diagnostic response exposed explicit cache-write usage omitted by the old test estimate. Test-only audit now charges 30m/12h writes, conservatively prices missing write metadata, and reserves the highest Standard long-context12h tariff before dispatch. All historical journals are preserved; reconciliation carries US$0.611848 including diagnostic/prior unknown exposure into new v2 journal. New journal upper US$0.00998282; cumulative conservative API upper US$0.62183082 against the original US$5 cap. New journal OpenAI usage-priced US$0.00168842 (7 calls,11309input/880output,1432cached-read/9856cache-write tokens);17 embedding requests retain full reservations. The larger cumulative allowance includes US$0.5253 for one prior unknown full-context call and is not a billed invoice amount. Details in `output/notes-followup-20261119/budget-reconciliation.json`; sanitized tracked report `docs/evidence/notes-followup-20261119.json`. One agent; Codex token/cost usage unavailable. Diagnostic began13:15 SGT; development/UI acquisition completed by13:32 SGT; no repeated semantic experiments.

Cleanup: all6 task-owned diagnostic/pilot/UI accounts revoked/deleted; independent SQL confirms zero users, sessions, private evidence-index rows, saved-library rows, reflections and highlights for their exact UUIDs. Owned production-build server PID33929 and launcher33859 stopped. No billable Supabase branch/project created. Exact next action: publish the inspected implementation/evidence as a stacked review PR naming #389 with explicit no-merge/deployment hold; retain the highlighted-passage failure and unrun fresh set. Before any rollout, resolve that search-admission limitation with a separate development sample and obtain the pending infrastructure decision to refresh hosted provenance. Do not weaken either gate, merge, deploy, or monitor CI.

Publication checkpoint: implementation/evidence pushed as `1c1b76600f7f6388f030e0faacf9b4a394240b18`; ready-for-review PR [#391](https://github.com/Jseow008/ThePlayBook/pull/391) targets parent `codex/fix-library-evidence-routing`, carries `stacked-pr` and explicitly names #389. GitHub's17-file list matches inspected child scope. Auto-merge is disabled; no CI monitoring or deployment. This final status-only addition is intentionally uncommitted to avoid retriggering CI for a handoff note. Exact next action on further authorization: address D-N3 search-admission limitation on development data while preserving the failed evidence/unseen fresh12; obtain separate infrastructure decision before any billable hosted verification, then clear fresh qualification/provenance before proposing release.

### Highlighted-passage search correction — 19 November 2026

User authorized investigating/fixing the remaining highlighted-passage miss and retesting, with issue explanation. Same worktree/branch, on #391 atop #389; fetched origin and confirmed #391 is open at `1c1b76600f7f6388f030e0faacf9b4a394240b18`. Existing uncommitted status note preserved. Luna/none, prompt text, model settings, retrieval threshold0.55, current owner/scope/date constraints and live website remain unchanged; #344/#347 untouched. Separate hosted infrastructure cost consent is still pending and no billable branch/project is authorized by this request.

Root cause: the same semanticQuestion string was sent to both the evidence selector and embedding search. Its selector-only grounding instructions diluted the follow-up's user topic in vector search. Controlled development probe in `output/highlight-search-20261119/wrapper-ablation-diagnostic.json` found wrapped original0.534101, versus user-topic/request-only0.562163 against the exact stored highlight (prior wrapped resolved0.530083), crossing the unchanged0.55 threshold. Fix adds a separate bounded user-only embeddingQuestion, preserving whole prior user turns/current resolved request, and retains the original fully guarded semanticQuestion byte-for-byte for Luna. Notes personal retrieval and Library's shared source/personal embedding now use the separate text; fresh independent questions are unchanged. No new provider call or prompt text is introduced. Test harness candidate identity now also covers changed `lib/server/personal-retrieval.ts`.

Current candidate hash `b73be4f9bbadd6d072d2bd21657b8b9a1d685dad6d557378fdc285d25e103dd2`, plan hash `2d86a48b7d61a4459b671813d7a58fa2cdc526ffe01359602693ca3b4cc06e44`. Same six development questions passed6/6, including exact stored highlight with available citation; hash-bound manual review saved before fresh execution. The previously unrun fresh12 questions were copied unchanged; currently running once in chat groups. Three planned UI cases include actual prior-turn warmups and a new narrow highlighted-passage follow-up. First unit attempt had one newly written expected-string mismatch (notes versus saved ideas); corrected to the test's actual user input, no application/model change. Focused185/185 then passed, lint/typecheck/build including Sharp/CSS and harness6/6 passed. Full unit2634 passed/324 skipped/one known provenance failure; old hosted evidence was not rewritten or waived. Carry US$0.621831 prior upper into new audit (includes all earlier tasks), same original US$5 cap, including the controlled embedding diagnostic. One agent, no semantic retries/tuning against held results. Exact next action: finish/review fresh12 once, run3 actual UI conversations, independently verify owned cleanup, stop server PID38464/its launcher, summarize costs/evidence, update #391 with explicit no-merge/deployment hold; no CI monitoring.

Completed validation: development6/6, fresh12/12 (Library2, Notes8, author2), real UI3/3 with3 actual preceding-turn warmups. All exact stored quotes/citations passed, no page errors, missing-record/topic/date/filter cases safely refused or clarified. Highlight first-text timings5.282s development,5.774s fresh highlights-only,5.280s narrow UI. Actual UI viewport1440/390, keyboard submission only. Fresh author motive refused unsupported explanation; clock-time distinction matched current source. No failed semantic attempts or question changes; prior failures preserved. This source change is validated by new answers, not reused old outputs. Acquisition13:39:28–13:43:18 SGT (3m50s); one agent, Codex usage unavailable.

Independent read-only SQL confirms all10 task-owned accounts/sessions/index/library/reflection/highlight rows are gone after revocation/deletion. Server38464 and launcher stopped; no task harness/process remains. Current-turn conservative API upperUS$0.02487564, including wrapper diagnostic/indexing; cumulative upperUS$0.64670664, within originalUS$5 cap. OpenAI20 calls,34428input/2426output tokens,10624cache-read/23744cache-write, usage-pricedUS$0.00429324;42 embedding requests retain complete allowances. This is not an invoice charge. Sanitized current evidence: `docs/evidence/highlight-search-20261119.json`; raw frozen plan, responses/reviews/audit/screenshots/logs remain untracked under `output/highlight-search-20261119/`.

Exact next action: commit/push intended correction/evidence on #391, inspect GitHub file scope and update description to current6/6+12/12+3/3 results. Leave auto-merge disabled, parent#389 and #344/#347 alone, live website unchanged. Only outstanding validation gate is fresh hosted provenance; do not rewrite historical evidence, provision billable infrastructure without the separately pending cost consent, merge, deploy or monitor CI. Further release planning must first resolve hosted infrastructure decision and run current-code hosted qualification.

Final publication checkpoint: pushed `b5c9ab31490a81c21a97158c9a6473ff10c7ad0f` on the same branch/worktree; #391 title/description now reflect the final search/grounding implementation and6/6+12/12+3/3 evidence. GitHub's24-file child list matches inspected scope against parent#389; `stacked-pr` retained, auto-merge disabled. No merge/deploy or CI monitoring. This status-only final note is intentionally uncommitted to avoid retriggering CI. The requested highlighted-passage fix/retest is complete; exact next release action is obtain the separately pending hosted infrastructure decision, qualify the current source against hosted verification, then refresh current-hash provenance honestly before considering release. Historical evidence, source prompts/model settings, live website and #344/#347 remain unchanged.

### Hosted qualification and authorized release — 19 November 2026

User explicitly approved temporary Supabase US$0.01344/hour plus usage and authorized hosted qualification, then merge #391 into #389, production deployment and targeted production tests only after all checks pass. Luna/none and prompts unchanged; original cumulative application API capUS$5 remains. Same branch/worktree, implementation `b5c9ab31490a81c21a97158c9a6473ff10c7ad0f`; fetched main now`21720449` (#390 Notes test timing), preserving its independent test changes and #388 Search font fix. #344/#347 untouched. This authorization supersedes prior release/monitoring holds within the requested scope.

Temporary Mumbai branch created at06:12:06UTC: branchID`61554186-5977-4107-9deb-edf611cc5bf0`, candidate ref`jdfxjwhzhmbjqbhknbam`, parent production`xmuqsgfxuaaophxnwure`; with_data=false. Candidate credentials/private synthetic-admin manifest in mode0600 `/tmp/netflux-chat-hosted-20261119/`; no production content/users/data copied. Branch has fresh122 migrations matching production by version/name, all14 schema categories match by fingerprint/object count. No new migration or production database/config changes; full historical reset rollout not repeated for app-only release. Five candidate security SQL checks passed. Candidate-only worker/maintenance passwords generated, spending policy enabled with bounded test allowance; production unchanged. Initial API fixture preflight hit transient new-branch DNS ENOTFOUND before creating accounts/calls; independent DNS/health then succeeded, fixture setup completed once. No semantic retry. Docker listing was unresponsive, so only owned listing was stopped; existing Docker backend untouched. Built official Redis8.4.0 in private temp, dedicated loopback instance PID46849, real HTTP bridge57480, local telemetry57481, TLS3443 to app3402. Local production candidate build succeeded against hosted DB, launcherPID46843/appPID47110, owned processes only. This matches prior hosted-gate topology and does not prove Vercel/Upstash production transport.

Synthetic hosted sources2/segments2 plus one confirmed admin created; source vectors generated with real Gemini. Frozen6 chat cases and3 UI conversations in `output/chat-hosted-20261119/plan.json` cover original note reference, highlighted passage reference, Library inventory/attribution, grounded author cause and unsupported motive after preceding turn. Test-only acquisition overlay adapts existing harness to synthetic source identities and local trusted TLS; application code/model/prompts unchanged. Real provider ledger carries prior conservativeUS$0.646707 and enforces originalUS$5 hard cap. Seven-check repository production smoke and six-case hosted pilot currently running. Exact next action: review both results, run3 UI conversations if pilot passes, cleanup all synthetic fixtures/admin/sessions and delete temporary branch immediately after evidence collection, stop owned services and scrub private credentials. Then write new current-hash hosted evidence (preserve Nov14 history), update provenance test binding, pass local checks and publish once to #391. Only after required GitHub checks pass merge391→389; update389 with current main without losing independent changes, recheck required gates, merge389→main, verify deployment identity and run targeted production tests under remaining API allowance. Do not push production database migrations.

Hosted setup correction retained: first smoke6/7 (admin failed), pilot stopped at preflight503 before any Luna questions. Current hardened rate-limit client requires HTTPS; prior Nov14 test bridge used HTTP. Changed ONLY candidate test bridge/URL to HTTPS and trusted its specific local CA through NODE_EXTRA_CA_CERTS; production security unchanged. First-attempt evidence preserved (`smoke-http-redis.json`, `preflight-http-redis.json`); fixtures cleaned. Corrected smoke7/7 and pilot6/6 passed with exact quotes/current citations/Library attribution/author causal/source controls.

Hosted UI qualification retained2/3: narrow highlight and author post-warmup refusal passed, Library HU-L returned no evidence for “Give the earlier note word-for-word, please.” after its actual warmup successfully displayed the correct note. No release. One instrumented diagnostic on unchanged application succeeded; captured input confirms topic and note are present, so this is an intermittent rejection rather than a proven search/transport loss. Diagnostic success was NOT counted as qualification or used to erase the failure. Private selector capture contains only synthetic content; no headers/secrets. Countermeasure within existing reference resolution: when the prior user explicitly names one record about/on/regarding a single topic, repeat that complete user-authored description in the resolved current request instead of leaving “the note” dependent on the history wrapper. Preserve raw question, temporal/plural ambiguity safeguards, full topic/date/negation, selector instruction strings and Luna/none. Multi-sentence descriptions are not promoted into current instructions. Focused161/161 (6files) passed including new regression/constraint tests.

New frozen development2 (HU-L regression plus highlight), fresh6 and new real UI3 in `output/chat-hosted-20261119/topic-resolution/`, frozen before new candidate responses; original questions/results remain historical. Candidate is rebuilding on current source; ordinary lint running. Hosted branch remains approved/live for verification only, no production changes or PR merges. Dedicated real Redis PID46849 remains owned; server is launched by `output/chat-hosted-20261119/host.mjs`. Security advisors have only12 INFO private no-policy notices, matching production; fresh-database unused-index/Auth-connection notices are informational. Advisor evidence saved in `docs/evidence/luna-none-hosted-advisors-20261119.json`. Exact next action: commit local implementation/checkpoint without pushing, review new build, run development2 once then fresh6/UI3 only if it passes, rerun7 smoke on final build, cleanup/delete branch, refresh provenance binding and publish one CI update. No semantic retries or weakening failed-case expectations.

Design reassessment: local unpublished commit`215ab504` repeated the user topic explicitly in the current request. Its hosted development2 retained the Library miss (HD-L failed, HD-N passed); fresh6/UI3 were NOT run. Two query-only forms did not establish reliable prior-record identity, so that countermeasure was reverted to b5c9ab31 behavior before another experiment. Diagnostic success is still not qualification. Original attempted source215ab and all failed artifacts remain in history/output; no push/merge/deploy yet.

Replacement uses the existing encrypted owner-bound citation issued in the immediately preceding Library answer as record identity only. A bare previous/earlier note/reflection/highlight quotation can resolve exactly one matching personal reference through ordinary authenticated RLS, compare current fingerprint/source identity, quote the current complete field, then recheck row freshness and active personal session before emitting a newly sealed citation. Assistant prose and encrypted historical text are never quotation authority. Invalid/expired/changed/deleted/multiple references clarify rather than guess; new date/topic constraints cannot use the shortcut. Requests without citation data retain existing bounded-topic retrieval. No new endpoint/schema/settings/prompt strings/model changes. Exact follow-ups with valid references avoid an embedding/model call. New security/route tests cover tampering, account mismatch, expiry, field mismatch, ambiguity, changed/deleted/empty records, operational errors, request bounds, late revocation and explicit constraints. Focused102/102 (4files), typecheck and lint passed; candidate build passed. Harness identity now also covers changed `lib/server/evidence-citation.ts`.

Current final-attempt evidence directory `output/chat-hosted-20261119/signed-reference/` copies the same frozen fresh6/UI3 unchanged. Development2 now uses actual browser warmups so server-issued citations are present (not synthetic assistant placeholders); same failed Library wording/expected exact note retained. Actual UI pilot2 and repository smoke7 currently running against final rebuilt candidate. Same cumulative ledger/priorUS$0.646707, no reset. Branch`61554186-5977-4107-9deb-edf611cc5bf0`/ref`jdfxjwhzhmbjqbhknbam` remains billable until cleanup; never production. Exact next action: review development2 once; only if both pass run frozen fresh6 and new UI3; then independently clean all own accounts/sources, delete branch and stop private Redis/app/bridge/TLS. Bind new hosted evidence to current code hashes, preserve old evidence, pass local suite and required CI, then authorized391→389→main release and targeted production checks. Do not claim hostedGatePassed until final qualification and cleanup pass.

Hosted qualification completed on implementation`97cc8795f615e9234c1827227808d6bbf389e80c`, application hash`32f612d4c43f847c86790dfc989fda8b211366c32f89928d66b736e43697d876`: final smoke7/7, actual-UI development2/2, frozen fresh6/6 and new browser conversations3/3 (1440/390 widths, five actual preceding-turn warmups across development/final UI), zero page errors. Former Library miss passed at1.005s; fresh Library direct quote0.933s with exact current note and new available citation. Notes exact highlight and author supported/unsupported/source controls passed. All original failures and unsuccessful query-only attempt preserved, not relabelled or favorably retried. No paid grader or prompt/model change.

Cleanup completed before CI waiting: all21 task-owned accounts/sessions and owned evidence-index/library/reflection/highlight rows independently counted zero; synthetic2 sources/2 segments deleted and counted zero. Temporary branch deletion succeeded; subsequent Supabase list_branches shows production main only. All owned app/Redis/bridge/TLS services stopped, private environment/API/database/password/key files scrubbed. Temporary branch existed06:12:06UTC to approximately06:46UTC; quoted hourly charge plus usage separate from API cap, invoice not yet available. Initial production read-only migration dry-run used an outdated Desktop migration directory and correctly refused; reran from isolated `production-readonly` directory with this candidate's122 migrations and production ref, reporting up to date. No migration repair, production push, schema or environment change. Schema14-category and122 migration field comparison remain exact; JSON property order was ignored correctly.

Fresh immutable hosted evidence `docs/evidence/luna-none-hosted-20261119.json` binds14 application code files (including signed-citation helper) and records passed gate, synthetic-only fixtures, cleanup, deletion, limitations, failed attempts and provider accounting. Nov14 evidence and historical model responses remain unchanged. Provenance test now points to the fresh qualification and additionally requires distinct project refs, fixture cleanup and candidate deletion. Full local suite2646 passed/324 skipped/zero failures; source lint/typecheck/build passed, focused102/102 and acceptance harness6/6 passed. Current cumulative API conservative upperUS$0.69524516, including all earlier/failed/diagnostic exposure, within originalUS$5 cap.

Release next action: publish evidence/provenance/status once to #391, inspect its GitHub file scope, wait for every required check and preview/security checks to pass, then merge391→389 as explicitly authorized. Fetch resulting parent, merge current origin/main21720449 (or any newer independently reviewed main) into389 preserving #388 Search font and #390 Notes test timing plus all status notes; chat code hashes must remain identical to hosted evidence. Pass required checks on combined parent, merge389→main and verify actual production deployment commit/team/project. Run a frozen targeted production plan under the remaining original API cap: six chat requests across Library/Notes/author and desktop/narrow views; valid signed Library reference must be intercepted/validated before dispatch to guarantee zero provider calls on that quote. Conservative maximum seven OpenAI calls atUS$0.5262 each plus one bounded index-worker batch (20claims×64vectors atUS$0.0003072/vector) and three query embeddings totals underUS$4.78 including priorUS$0.695246. Abort rather than exceed bound, no retries, no settings/prompt changes. Use synthetic own private accounts/notes only on production, never alter public content; clean all own data afterward. #344/#347 untouched. User has authorized deployment monitoring for this release; do not stop at CI publication.

Active release checkpoint: pushed qualification/provenance commit`32752b3f4da5182831576a23c7f40ba6b311ff2e` to #391; GitHub's29-file child list inspected and matches intended scope, `stacked-pr` retained and parent#389 head remains`b9b0de7c`. PR scope, Security Validation, Catalog Search Evidence and Vercel preview passed; CI validate run`44475279700`, job`135394210140`, is executing E2E (started07:00:59UTC), no reported failure yet. Auto-merge remains off because the feature-branch base might be unprotected; wait for all checks, then use squash merge with exact head32752b3f. No PR merged or production deployment yet. This current status note is intentionally uncommitted; before switching to parent, preserve its patch under output and restore only this owned status edit, then apply it on parent and include with the required main merge to avoid another CI round.

Prepared bounded production runner `output/chat-production-20261119/run.mjs` (syntax checked; NOT RUN). It refuses to start without `deployment.json` containing verified `{origin:"https://www.netflux.blog",productionVerified:true,sha:<final-main>,deploymentId:<actual-ready-production>}` and verifies all14 qualified code hashes. It creates2 own internal-marker user accounts (no admin role),2 library memberships, own note/bare-highlight/reflections only, uses actual production UI6 questions plus2 zero-provider signed-reference privacy/freshness probes, actual custom-domain ingress/Upstash,1440/390 widths, and cleans all own sessions/users/records in finally. It reserves remote maximum7 Luna calls before dispatch, caps question counts/no retries, validates signed-citation presence before zero-provider requests and audits local index-worker Gemini calls; total hard upper remains belowUS$4.78 including priorUS$0.695246. Worker import was verified via `node --conditions=react-server --import tsx`; worker source is unchanged, uses service-only lease RPC and real Gemini. Do not add production questions without recomputing the originalUS$5 cap.

Runner pauses at `stage:fixtures-ready-for-index` / prints PRODUCTION_FIXTURES_READY. Read its2 owned UUIDs, use independent read-only SQL to verify no outside-owner pending/processing/missing personal index records and no unexpected own rows, then write `output/chat-production-20261119/index-go.json` as `{approved:true,users:[same UUID order]}` within120s. It indexes, waits own scopes ready and then tests. Production preflight currently found47 existing index records, all ready, before fixtures. After run independently verify owned users/sessions/private index/library/reflection/highlight zero; compare actual production alias/deployment SHA again. Vercel project`prj_RRMKGG4UCZLoJLVcai6dvhMuo47H`, team`team_KXwsPC8gvWpGbl99wpylvtsg`, slug`jseow008s-projects`, repository Jseow008/ThePlayBook. Do not copy real production data into another hosted environment. All temporary hosted branch resources are already deleted; private credential copies scrubbed and compiled Redis/private read-only workdir removed. Exact next action remains finish #391 CI → merge391→389 → integrate main/resolve STATUS append-only conflict preserving both sides → compare14 hashes → pass parent CI → merge/deploy → run production runner/cleanup/report.

Release phase advanced: all #391 checks passed, including full browser validation; squash merged391 into389 at07:22:34UTC, commit`fc58ce337b8416c77e93370d107375d8263155a5`. Switched this same worktree to parent branch`codex/fix-library-evidence-routing` and fast-forwarded to that merge. Current main advanced to`1b5ca5dc` with independently merged #392 (only removes library hydration error toasts, retaining inline statuses), in addition to #388 Search font and #390 Notes test timing. Merged current main into parent. Only conflict was appended STATUS sections; both sides preserved, then earlier owned release checkpoint restored from its saved patch. All14 qualified application hashes are identical after integration, so relevant hosted chat evidence remains valid; no schema/model/prompt change. Main-only UI/test updates retained intact. Parent's combined local/full CI checks are next; do not merge389 until all pass.

Prepared production runner now also freezes two zero-provider checks for foreign-account and changed references, for8 total chat requests (6 functional plus2 security), while maximum paid calls remains7. Specific query dispatch is guarded and counts capped; ownership/fingerprint-invalid signed references cannot dispatch to a provider. It uses Asia/Singapore timezone, waits API requests before cleanup, and pauses for independent production index approval. Remote index allowance includes9 vectors for initial fixtures plus the deliberate own-note freshness edit; worst combined upper remains belowUS$4.78. No production fixture/account has been created yet, no production tests run, and no production deployment from this release yet.

### Local Library and Notes comparison integration — 19 November 2026

User authorized local integration and duplicate protection, 50–100 fresh checks, US$10 cumulative API cap, and no deployment. Isolated worktree `/Users/j/.codex/worktrees/local-grounded-comparisons/Lifebook`, branch `codex/local-grounded-comparisons` from fresh origin/main `0faadc677df6b785b1a92a36e60c23e939ba772f`, local implementation commit `b3048e6b`. Original worktree untouched. Nine intended files committed. No push, PR, hosted branch, deployment or production changes. Prompt builders, selector prompt, Luna/none and final phase adapter retained; moved the existing Library formatting suffix into a shared function. Explicit comparisons run an optional Luna call with freshly selected evidence, then prepend the answer while preserving excerpts, citation links and Notes export offsets. Verbatim and empty evidence use their existing paths. Library rechecks evidence and session after synthesis; Notes checks again before replay publish and on recovery.

New migration adds a one-shot comparison reservation per Notes request owner and attempt using existing locks, nonce, service role and spend ledger; requires a prior selection reservation. Superseded requests can settle and cannot publish or reserve again. Applied only to disposable loopback PostgreSQL17.11 with original replay/spend/quota migrations and synthetic Auth/schema scaffolding. Real SQL replay suite 10/10, including 32 concurrent copies and eight attempts per reservation stage. Integrated Notes duplicate returned 409 while original ran, then returned exact cached reply/citations after completion, zero extra Luna calls. All 12 fixture identities deleted, local disposable data and credentials removed, and listener stopped.

Original 2 partial cases passed integrated retest. Frozen 50-case plan ba0dcef0e7ba7beef20eabd47baf52f9a43a9a5a340c10b2532d43ee6aa16eea, held until development pass; 25 per chat across ten evidence sets, ten each comparisons/follow-ups/evidence limits/verbatim/missing evidence. Once only. 48 full passes, 2 partial, 0 failures. L3-3 comparison call timed out, original cradle excerpt/citation fell back safely. N2-3 withheld the unsupported faster-search claim but included a tangential after-shoot fact. 25 generated comparisons, 10/10 verbatim, 55 citations resolved correctly, preserved excerpts and export offsets. Real Luna, routes, local replay/spend/quota DB; synthetic ranking, capture data and auth. Does not qualify live ranking or production readiness. Scorecard `output/comparison-integration/review.json`. 80 dispatches, 79 usage settlements estimated US$0.0127583, one unknown timeout retained US$0.5253375. Conservative cumulative upper US$4.6908668 of US$10. No paid Gemini calls. One agent.

Local typecheck/lint, migration uniqueness, 116 focused tests, 10 real database runtime tests, and 34 capacity harness checks passed. Repository unit suite 2659 pass/324 skip/one failure: intentionally preserved hosted-provenance gate requires fresh hosted evidence for changed route hashes. Initial broad run picked up the opt-in evaluation runner; moved it outside auto-discovery and reran without provider calls. No hosted gate waived or evidence rewritten. Exact next action: report; no deploy or push. A release still needs hosted verification.

### Local comparison timeout and Notes relevance corrections — 19 November 2026

User requested investigation/fix/retest locally before any hosted verification, with advance notice if additional investigation was needed. Same isolated worktree and branch codex/local-grounded-comparisons, integration parent b3048e6b, local fix commit 3c2fd934. No push, production migration, hosted verification or deployment. Luna/none, existing prompt text, replay rules and overall request/retrieval deadlines unchanged.

Original L3-3 trace: selector completed in 2.83s, then optional comparison reached the hard 15s timeout before headers, and returned exact extracts. Upstream cause unknown. Fix uses remaining time up to 24s for Library comparison, preserving 6s before the existing 35s retrieval/50s route bounds for freshness/reply, and no provider retry; skips late optional work. Controlled retest delayed the one real provider response to 16.202s before headers so it would have hit the old cutoff. Returned cradle detail, acknowledged missing second passage and preserved existing excerpt/citation. One subtle response limitation: it could have named the unrepresented typing method explicitly.

Original N2-3 had a selected reflection stating generic time savings, not faster searches. One disclosed diagnostic using original candidate captured both assessments as adjacent and explicitly lacking searches, confirming nondeterminism. Fix adds a narrow factual anchor for explicit Notes comparisons in the form of whether an action made a named activity faster/slower/easier/harder. Stored excerpts must name the activity or a supported inflection; topic labels/prompts do not count and Luna still verifies the relationship. The original retest declined with zero Luna calls and no tangential citation. Final guard skips pronouns; a no-provider equivalence check confirmed unchanged acquired inputs/decisions for all affected fresh cases. This lexical guard may miss differently worded activity aliases.

Both original cases passed the fixed path and frozen fresh12 ran once. Eleven fully passed, one partial (RN3-2 correct comparison and both relevant setup notes, added unrelated detail about taking markers home). This is an extra detail within a relevant note, separate from original unrelated evidence selection. Fresh two exact quotes, exact excerpts and all 16 fresh citation resolutions retained. Earlier development gate predicate demanded the exact word typing; stopped before any fresh provider call and corrected to the already specified supported fact and missing-side outcome. No paid favorable retests. 22 Luna calls across diagnostic and all retests, all usage recorded; estimated incremental US$0.003655, cumulative conservative US$4.69452234 against US$10. One agent. Evidence `output/comparison-repair/review.json`.

144 focused tests, 10 local PostgreSQL replay tests, lint/typecheck passed. Broad local unit run 2663 pass/324 skip/one existing hosted-provenance gate failure; unchanged gate requires new hosted evidence. Disposable loopback PostgreSQL stopped, credentials and data removed, all seven synthetic acquisition identities deleted. Exact next action: report remaining minor synthesis tangent and local verification; do not start hosted work or deploy on this turn.

### Notes comparison focus and hosted release qualification — 19 November 2026

Release work remains on `codex/local-grounded-comparisons` in `/Users/j/.codex/worktrees/local-grounded-comparisons/Lifebook`. Commit `a36eeddc` fixes RN3-2 by omitting a clearly unrelated trailing aside only from the synthesis context for a single specified outcome. The exact stored reflection, its citation, and its export offsets are preserved. Luna/none and prompt text stayed fixed. The original case and seven fresh local cases passed, as did 166 targeted tests. The local duplicate request returned 409 while running and replayed the identical completed output without an additional Luna call.

PR #394 merged independently at `f9c5f132`. The comparison branch integrated that exact main commit in `736f8a7c`, with no edits to #394's files. The final build and hosted qualification used that integrated commit. All seven application smoke checks and four reviewed Luna responses passed. Notes compared the two setup changes without the marker aside, and the verbatim request returned that aside intact. Library distinguished the source from the user's note, and author chat correctly attributed the ledger move to rain downstairs. All five cited links resolved.

Disposable Mumbai branch `tgdlbuimhoxlzbmvejxd` matched production's 14 schema categories before migration. After the comparison migration, only the intended constraint and function definitions differed. Generated types matched after normalizing platform metadata. All five ACL checks and DB-002 passed. Advisors had no new warnings or errors. The replay suite passed nine checks on its first run. The tenth hit Vitest's five-second deadline and passed unchanged with a 15-second deadline for the hosted calls. An author-control setup failed on a missing fixture manifest before paid calls, then the single question passed after copying the frozen manifest. The seven fixture accounts and two synthetic sources are gone, the temporary branch is deleted, and test services and private test credentials were removed. Evidence is in [the hosted qualification](evidence/luna-none-comparison-hosted-20261119.json). Hosted increment was at most US$0.008359, and cumulative conservative API spend was below US$4.71 of the US$10 cap.

Production backup completed at 2026-11-18 23:54 UTC. The production dry-run proposed only `20261119100630_notes_comparison_replay_stage.sql`. No production migration or deployment from this branch has taken place. Next action is to complete PR checks, obtain exact migration approval, refresh and compare the production dry-run, then apply only the approved migration before merging and verifying the production deployment.

## 2026-11-23 — Popular catalog ranking

The Popular view counts distinct accounts with a verified forward reading-progress change in the last 30 days. In `/tmp/nf-round-3` on `codex/audit-round-3`, a disposable transaction verified older-title ranking, account deduplication, stale activity, first-section opens, bookmark-only updates, filters, publication visibility, deletion and role boundaries. Search and guest-import component/unit checks passed. Only dated finishes can be backfilled reliably from legacy snapshots. Historic partial reads count on their next advance. Keep the database and application promotion gated on hosted rehearsal, reviewed production dry-run and live verification.
