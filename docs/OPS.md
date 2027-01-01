# OPS.md: Operational Workflows

> **Status:** Active  
> **Purpose:** Development, deployment, admin operations, and troubleshooting for the current Netflux implementation.

## Navigation and evidence dates

This is the operating procedure reference. The [database readiness tracker](./DATABASE_PRODUCTION_READINESS.md) owns workstream status and recovery-policy decisions; the [security tracker](./SECURITY_REMEDIATION.md) owns remediation evidence. See [INDEX.md](./INDEX.md) for the documentation map.

- [Database release gate](#22-disposable-hosted-database-verification) covers disposable testing, the production change list and [standing authorization](../AGENTS.md#standing-authorization).
- [CI security gates](#ci-security-gates) and [production verification](#production-verification-checklist): required release checks.
- [Backup and restore](#56-backup-and-restore-drill): current procedure, open proof, and dated records.
- [Elevated-key rotation and recovery](#45-supabase-elevated-key-rotation-and-emergency-recovery): routine and emergency procedures.

Dated enforcement, deployment, and recovery records are evidence from those dates, not fresh verification. Historical commands and completed migration records do not authorize repeating production operations. This documentation reconciliation runs no release checks and changes no release gates.

## P1 Library, sync and Notes release checks

### When live AI verification is required

Review the full candidate diff, including shared code, dependencies and configuration. Apply both rules when a change affects both areas.

| Change | Evidence required before merge |
| --- | --- |
| Library, sync or Notes controls with unchanged AI behavior | Run all three signed-in journeys below. A disposable build may use deterministic substitutes at the AI provider boundary. Keep the real application endpoints, database writes, indexing, retrieval and citation checks. Identify each substitute in the PR. |
| Provider integration, retrieval logic, indexing, prompts or model configuration, anywhere in the application | Exercise every affected path with its configured live provider. Record the provider and model, the behavior tested and the observed result. An exact quotation served directly from stored text cannot validate a changed generation prompt or model. |

For example, moving a Notes button requires the browser journeys. Changing the embedding model also requires live indexing and retrieval. Changing an author chat prompt requires a live author response even if Notes is untouched.

If the impact is unclear, resolve it before classifying the change as presentation only. Missing credentials or a spending limit leave a required live check open. Follow [standing authorization](../AGENTS.md#standing-authorization) before any metered call. Record any owner-approved exception with its exact scope and remaining risk.

At the final consolidated release review, run deferred live checks against the combined candidate using synthetic data. Link each result to its originating PR and record the commit, environment, provider, model, outcome and cleanup. Reassess coverage when relevant code or configuration changes. An offline pass never counts as a live result.

### Running the three signed-in journeys

The PR owner runs these three browser journeys before enabling auto-merge for changes affecting saved titles, reading progress, Library hydration, mobile Notes controls, personal indexing or Ask These Notes. Include changes to shared components, services or database functions that affect those journeys. Test the candidate commit on a preview deployment or a local production build connected to its rehearsal database. Use the database-facing release procedure below when applicable.

From a trusted checkout with dependencies and Playwright Chromium installed, provide the candidate's Supabase URL, anonymous key and service key through a private environment file. Choose a verified title with at least two readable sections in that database. The runner creates an ordinary temporary account, uses the existing title and removes the account in cleanup. The application determines which providers handle the synthetic note. The command below does not switch them off. For an offline run, configure the isolated server with substitutes and block outbound provider requests before starting the browser.

```sh
P1_APP_URL="$candidate_origin" P1_CONTENT_ID="$published_title_id" \
  node --env-file="$private_env_file" scripts/verification/p1-release.mjs
```

The command must exit successfully after all three checks and cleanup. Record the candidate commit, tested origin, date and three outcomes in the PR. A failed or missing result holds the release. Repeat on a new candidate if relevant code or configuration changes.

- **Cross-device Library** — Save a title and complete its first section. A separately signed-in browser must show the title in Saved and one completed section in Continue Reading while snapshot creation is rate limited.
- **Mobile Save and Send** — In a 390 × 844 touch browser, observe a simulated Library sync HTTP 429. Tap Save changes and Send and require successful responses from the real Notes endpoints.
- **Edited note and citation** — Wait for the original and edited note to index automatically. Ask for an exact quotation. The displayed answer and its opened citation must both contain the edited text.

## 1. Local Development

### 1.1 Install and Run

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app can run against either:

- a local Supabase CLI stack, or
- a hosted Supabase project

The old docs implied a hosted-only workflow. That is no longer accurate enough for this repo because `.env.example` still defaults to local-style Supabase values.

### 1.2 Environment Variables

Required app/runtime variables:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_KEY=...
NEXT_PUBLIC_SITE_URL=...
OPENAI_API_KEY=...
GEMINI_API_KEY=...
NEXT_PUBLIC_SENTRY_DSN=...
```

Authenticated library hydration and reading-progress sync also require
`SNAPSHOT_WORKER_DATABASE_URL` and `ACCOUNT_DATA_CURSOR_SECRET` on the local server.
Use the existing restricted `netflux_snapshot_worker` connection for the same
Supabase project as `NEXT_PUBLIC_SUPABASE_URL`; never substitute an administrator
or service-role connection. Without the worker URL, the snapshot endpoint returns
`503 CONFIGURATION`. A section completed in that state remains on the device,
unconfirmed by the server. Preserve the browser's local data, repair the server
configuration, refresh the library, compare both versions, and explicitly reapply
the intended change only after checking for a concurrent reset or deletion.
Vercel's Production Secret value is not available through a local env pull.

Optional:

```env
NEXT_PUBLIC_APP_URL=...
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
AI_DAILY_MESSAGE_LIMIT=20
AI_WEEKLY_MESSAGE_LIMIT=100
AI_MONTHLY_MESSAGE_LIMIT=300
SENTRY_DSN=...
SENTRY_AUTH_TOKEN=...
SENTRY_ORG=...
SENTRY_PROJECT=...
CRON_SECRET=...
RESEND_API_KEY=...
REQUEST_NOTIFICATION_FROM_EMAIL="Netflux <notifications@yourdomain.com>"
REQUEST_NOTIFICATION_REPLY_TO_EMAIL=...
```

Notes:

- Library, Notes and Author chat use `gpt-6-luna` with reasoning `none`; legacy provider/model overrides do not change interactive chat routing. `OPENAI_API_KEY` is required and there is no automatic provider fallback or escalation.
- `NEXT_PUBLIC_SITE_URL` drives metadata, sitemap, robots, and default OG URLs
- `NEXT_PUBLIC_APP_URL` is only used for API CORS header generation in `next.config.ts`
- `NEXT_PUBLIC_SENTRY_DSN` enables browser and server-side Sentry error monitoring
- `SENTRY_DSN` is optional when you want a separate server-side DSN; server monitoring falls back to `NEXT_PUBLIC_SENTRY_DSN`
- `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are build-time settings for source map upload and should not be treated as runtime health requirements
- `CRON_SECRET` protects background worker routes such as AI narration processing
- `RESEND_API_KEY` and `REQUEST_NOTIFICATION_FROM_EMAIL` power transactional request-board notification emails
- `REQUEST_NOTIFICATION_REPLY_TO_EMAIL` is optional
- OAuth client credentials are typically configured in Supabase/provider dashboards rather than read directly by this app

### 1.3 Supabase Migrations

If you are using a local Supabase stack:

```bash
npx supabase start
npx supabase db reset
```

For a disposable hosted development project, use the isolated workdir and project-reference guards in [§2.2](#22-disposable-hosted-database-verification). Check the cost before provisioning. A project link alone grants no production authority.

Rule: keep schema changes in `supabase/migrations/`. Do not rely on dashboard-only edits.

## 2. Testing and Verification

Use the launch-validation sequence below before a production push or after a preview deploy:

1. Validate production env values against `.env.example`.
2. Run `npm run lint && npm run typecheck && npm test && npm run build`.
3. Check `GET /api/health` and confirm the response is `ok`. Use `HEALTH_CHECK_SECRET` for detailed readiness and database monitoring.
4. Open `/admin` and confirm the launch-readiness panel plus the AI readiness badges and sync actions render.
5. Verify content and segment embedding coverage before treating Ask My Library as launch-ready.

Primary project scripts:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run validate:launch-env
HEALTH_CHECK_SECRET=... npm run check:deployment-health -- --url https://<your-production-domain>
```

For application changes, CI runs:

- lint
- TypeScript typecheck
- Vitest
- Next.js build
- Playwright

Batch related edits locally before publishing one ready PR or updating an existing PR. For an ongoing draft, CI checks route policy and scans for secrets. Marking the PR ready triggers fresh verification of the complete diff even without a new commit. Only use the ready revision's results for merge.

CI selects verification from explicit allowlists. Unknown and mixed executable paths retain full checks. Missing history, classifier failures and missing outputs never authorize reduced PR coverage.

| PR change | Application checks | Database/security checks | Browser projects |
| --- | --- | --- | --- |
| Allowlisted docs, agent guide, changelog, contribution guide, issue/PR templates | Route-shell policy only | Secret scan; no database setup | None |
| CSS under app/components/styles or passive public images/fonts | Lint, types, unit tests, dependency posture, build | Secret scan, audit, environment/migration validation and security unit tests; skip SQL and catalog evidence suites | All six |
| Only Vitest `*.test.ts` or `*.test.tsx` files under `tests/components`, `tests/hooks` or `tests/lib`, optionally with allowlisted docs | Route policy, dependency posture, lint, types, unit and capacity tests | Secret scan, audit, environment and migration validation, security unit tests | None |
| Database verification scripts/tests only | Same application checks | All security, SQL and catalog evidence suites | Desktop Chromium |
| Landing category, podcast or summary data routes only | All | All | Five landing-related specs across all six viewports |
| Allowlisted independent Playwright spec edits only | All | All | Changed specs across all six viewports |
| Other application code, migrations, dependencies, CI/test configuration, unknown or mixed executable paths | All | All | All six |

For each full or unit-only run, `validate` runs `npm run test:ci` and Security Validation runs `npm run test:security`. The workflow policy tests compare both Vitest file lists with the full local `npm run test` suite. Any missing or repeated file fails the check. The capacity harness runs once in `validate`.

The exact allowlists live in `scripts/classify-ci-changes.mjs`. Shared utilities, hooks, other API routes, server actions, components, browser helpers and server helpers retain full verification. The compiled Chromium and WebKit journeys run even when the development-server selection is narrower. Presentation changes still start disposable Supabase for browser checks. Unit-only changes skip the disposable stack, build and browser checks. Required `validate` and `Security Validation` jobs continue reporting results and blocking merge on failures; PR scope remains required. Reduced selection does not change production migration authorization or §2.2.

On the first push run for a merge to main, `scripts/reuse-ci-browser.mjs` checks the merged PR, the latest CI run on its head and that attempt's job and report metadata. Only a successful same-repository PR run started within 24 hours with the full browser report for the identical checked-out Git tree can supply the development-server matrix. The Actions summary links to that run. No report is downloaded. Failures, missing evidence, partial runs and manual reruns execute the full matrix. To force fresh browser verification, rerun the main workflow. Build, compiled smoke, unit, security, catalog and database checks run independently on main.

CI and nightly restore Chromium and WebKit binaries from a cache keyed by Ubuntu release, CPU architecture and the dependency lockfile. Only main writes the cache. The installer still verifies the browsers and installs system dependencies. The npm download cache remains enabled. Compare restore plus installation time before claiming a saving.

Nightly Responsive E2E runs all six projects daily and on manual dispatch. Playwright splits the complete selection across two independent jobs. Each has 45 minutes, one browser worker, the same local Supabase credentials and restricted snapshot worker as CI, and its own disposable stack. Shard 1 also builds and tests the compiled public journeys. Both jobs run to completion if one fails. Inspect both `nightly-responsive-report-1` and `nightly-responsive-report-2` artifacts before reporting totals. Count retries once and report skips separately. Missing reports, empty runs or unexpected failures fail verification. No production credentials or data are used. Nightly verification is asynchronous and does not block an earlier merge.

**Browser timing and coverage.** Open a CI or nightly job summary for the ten slowest cases, tests that passed on retry and skip counts by category. The Playwright artifact contains `browser-profiles/compiled.json` and, when the development matrix ran, `browser-profiles/responsive.json`. Filter by file, title and project. Durations include retry attempts. Compare runs with the same selection. Never count skips as passes. For an identical merge, follow the linked PR for the responsive profile.

The disposable local reading seed contains two sections. The responsive steps use its explicit read path to exercise public reading and keyboard Continue under both motion settings. Protected smoke, privileged writes and authenticated journeys retain their separate opt-ins. Do not copy production credentials into PR jobs. Use a throwaway account and matching local app for authenticated coverage. Inspect development-server restart warnings alongside any connection failures before changing test timeouts.

**Disposable databases.** Keep separate local Supabase stacks for browser CI, SQL security and catalog performance. The browser suite uses the snapshot worker and seeded content. Both SQL jobs reset their databases. Security harnesses mutate fixtures and can distort catalog timings. A common live database would require serialisation, fresh resets, new credential boundaries and independent evidence that timing thresholds remain valid.

**Monthly Actions usage.** The [report workflow](../.github/workflows/actions-usage.yml) runs at 02:17 UTC on the first day of each month. Open its job summary or aggregate `actions-usage.json` artifact. For a backfill, dispatch from main with a completed UTC month such as `2026-11`. It counts job attempts by start time, rounds each positive duration up to a minute and includes parallel jobs, retries, failures and cancellations. The estimate excludes skipped and zero-length jobs. Deleted runs are unavailable. Rate limits and incomplete results fail the report instead of publishing a partial total. Compare with GitHub Actions metrics and consult billing separately for charges. Only read access is required. No billing token is used.

**Future private repository review.** Before changing visibility, compare the last 30 days of Actions usage by job with the target plan's included usage. Confirm that the Actions budget blocks overages and included usage alerts are enabled. Exhaustion can stop required checks. Keep branch protections and resolve capacity before merging. Verify the plan supports private branch protection. Confirm required checks and GitHub App access for the private repository, Vercel ownership and commit-author permissions for both preview and production. Recheck the protected operator procedure below. Private GitHub Pro repositories lack required environment reviewers. Test a protected branch, preview build, public smoke and operator verification before the next release.

Assess scheduled workers using observed runs, queue age and delivery requirements. A five-minute HTTP schedule can issue 8,640 requests in 30 days. Account for hosting, email and embedding costs before moving a worker. Keep disabled jobs disabled. For a future [Supabase Cron HTTP job](https://supabase.com/docs/guides/database/extensions/pg_net), verify the network extension and Vault configuration, use a scoped credential, and test on an isolated target. Disable the old trigger before enabling the replacement. Check one bounded batch, retries and queue age. To roll back, stop the replacement before restoring the original trigger.

Superseded PR runs are cancelled; main/manual runs are not. Chromium installation serves all six viewport-emulation projects. Local work should run affected checks without automatically repeating the entire CI suite. Test classifier edge cases and workflow conditions whenever changing these rules; compare actual job completion times before claiming wall-clock savings.

Relevant config:

- `vitest.config.ts`
- `playwright.config.ts`
- `tests/setup.ts`
- `.github/workflows/ci.yml`

### 2.1 Launch Smoke Checklist

Use this checklist after the validation sequence above:

- `GET /browse` loads content and the first card opens a preview
- `GET /preview/[id]` renders title, CTA, and metadata
- `GET /read/[id]` renders segments and reader controls
- `/login` signs in and `/auth/callback` redirects back to the requested page
- Landing-page newsletter subscription returns success and creates or reactivates an `email_subscription` row
- Newsletter unsubscribe links using `/api/email-subscriptions/unsubscribe?token=<unsubscribe_token>` mark the row `unsubscribed`
- `/admin-login` reaches an admin session
- Admin-only routes reject non-admins with `401` or `403`
- Create a content item, upload a cover image, save, and publish
- Refresh `/browse`, `/search`, `/preview/[id]`, and `/read/[id]` after publish
- Run content embedding sync for new or edited verified content
- Check Gemini segment coverage for verified items before using Ask My Library
- Confirm a published item returns a stored JPEG from `/api/og/content/<id>/story` after background generation completes

If any of the above fails, stop the launch and fix the underlying route or environment issue before retrying.

See [Category Taxonomy](./CATEGORY_TAXONOMY.md) for the current Search topics and how retired category URLs are handled.

### 2.2 Disposable Hosted Database Verification

Run this gate before any database-facing production release. Under the owner's [standing authorization](../AGENTS.md#standing-authorization), an explicit production release request covers the exact in-scope, non-destructive migrations that pass this procedure. Record the request and reviewed list in the PR. A new confirmation is unnecessary for the same operation.

Start with existing isolated resources or a disposable CI database. For checks that depend on hosted behavior, use an isolated hosted candidate such as a [Supabase preview branch](https://supabase.com/docs/guides/deployment/branching). Check incremental cost before creating any database, branch or hosted project. Obtain approval before incurring any charge outside Codex API usage, even for a short-lived resource. Continue free checks independently.

The gate also covers changes to snapshot, hydration or mutation paths without a new migration. Run the applicable hosted application and behavior checks against the candidate. Mark migration-only steps as inapplicable. Record the candidate commit, environment identity, passing checks, cleanup and limitations in the PR before promotion.

**Equivalent verification.** If a local tool is unavailable, use a trusted connector, CI runner or another approved environment without asking again. Keep the target identity, candidate revision, isolation, access controls, assertions and acceptance criteria unchanged. Record the unavailable method, substitute, results and limitations in the PR. CI can prove migration replay and database behavior. Hosted ingress, provider interactions and authenticated workflows still need evidence for those behaviors.

If coverage is incomplete, stop the affected promotion and resolve the gap. For a proposed security or release safeguard exception, explain the missing proof, risk and mitigation once. Record the owner's explicit decision in the PR before relying on it. Never mark a skipped or failed test as passed, bypass a required check or substitute a post-release result for pre-release evidence.

Hard stops:

- Use an isolated Supabase workdir. Never relink the repository workdir away from production.
- Record both project refs and prove that the candidate ref is not the production ref before any destructive command.
- Never run `db reset --linked` unless the isolated workdir's `.temp/project-ref` exactly matches a disposable candidate created for this run. Never reset a reused environment.
- Do not copy production users, personal data, content, database secrets, or Storage objects. Create synthetic fixtures only after the schema replay succeeds.
- Stop on any unexplained destructive diff, privilege expansion, schema mismatch, failing role test, advisor regression, type-contract mismatch, or application-smoke failure.

For a new hosted candidate using the CLI, follow these steps.

1. For a new hosted project, confirm the cost rule above, use the approved organization and region, and keep its unique database password only in a private temporary directory.
2. Create an isolated workdir and copy `supabase/` into it without copying the repository's `supabase/.temp` link metadata.
3. Link only that isolated workdir to the candidate project.
4. Verify the guard before proceeding:

```bash
test "$CANDIDATE_PROJECT_REF" != "$PRODUCTION_PROJECT_REF"
test "$(< "$CANDIDATE_WORKDIR/supabase/.temp/project-ref")" = "$CANDIDATE_PROJECT_REF"
```

Replay and compare:

```bash
npx supabase db push --linked --dry-run --workdir "$CANDIDATE_WORKDIR"
npx supabase db push --linked --workdir "$CANDIDATE_WORKDIR" --yes

# Only for this run's new disposable candidate after verifying the ref.
npx supabase db reset --linked --no-seed --workdir "$CANDIDATE_WORKDIR" --yes
npx supabase db push --linked --dry-run --workdir "$CANDIDATE_WORKDIR"

node scripts/compare-supabase-schema.mjs --candidate-workdir "$CANDIDATE_WORKDIR"
```

The final dry-run or equivalent comparison must show no pending migrations. Require a match in every schema category against the expected schema for that revision. The fingerprint covers relations, columns, constraints, indexes, functions, function ACLs, policies, relation ACLs, views, triggers, relation comments, required extensions, enum definitions and Storage buckets.

Generate fresh production and candidate database types into private temporary files. Compare them after normalizing only known platform metadata such as `__InternalSupabase.PostgrestVersion`; review every other difference. If the schema contract changed, update `types/database.ts`, remove obsolete casts or type-safety exceptions, and run `npm run typecheck`.

Run all candidate security checks with `SUPABASE_DB_URL` set to the candidate's direct or session-pooler URL:

```bash
npm run security:function-acls
npm run security:admin-rpc-acls
npm run security:analytics-rls
npm run security:embedding-table-reads
npm run security:storage-bucket-listing
```

Run DB-002's transactional behavior proof on local or explicitly disposable databases only:

```bash
SUPABASE_LOCAL=1 npm run database:highlight-preservation
DB002_TEST_DB_URL="$DISPOSABLE_DATABASE_URL" npm run database:highlight-preservation
```

The runner intentionally refuses the repository's normal linked database path. Never set `DB002_TEST_DB_URL` to production. The proof uses synthetic fixed fixtures, cleans them up in the same statement, and fails the release if edits, reorders, additions, removals, embeddings, artifacts, or highlights violate the DB-002 contract.

Set `SUPABASE_PROJECT_REF` to the candidate ref and run `npm run security:supabase-advisors`. Retrieve and review the performance advisor as well. An empty candidate can report more unused indexes than production; the difference must be explained, while schema/RLS/index-design findings must still match the intended release.

Application gate:

1. Create a synthetic confirmed admin profile, one synthetic verified content item, and its synthetic segment in the candidate only.
2. Build the application with candidate Supabase public and service credentials.
3. Start the production build on an isolated port bound to loopback. Supply the disposable candidate `SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`, `HEALTH_CHECK_SECRET` and `SMOKE_READ_PATH` through the approved local environment. Do not load production secrets or set `PRODUCTION_SMOKE_BASE_URL` for this rehearsal. Explicitly select the loopback form-submission rehearsal:

   ```bash
   PRODUCTION_SMOKE_LOCAL=1 PLAYWRIGHT_BASE_URL=http://127.0.0.1:4310 \
     npx playwright test tests/e2e/production-smoke.spec.ts --project=desktop-chromium --reporter=line
   ```

   Keep the candidate's existing loopback forwarded-host/client-IP setup if needed for its callback and admin gates (see the [previous built-app rehearsal](./CONTENT_CONTINUITY.md)); do not bypass the gates or change production IP rules.
4. Require all seven checks: login, missing-code callback, browse, public read, anonymous admin denial, authenticated admin RBAC, and shallow/detailed health.
5. Run repository typecheck and targeted lint for any changed verification code.

Production go/no-go:

- Verify a fresh production backup appropriate to the planned mutation. Check backup metadata first. Follow the [spending rule](../AGENTS.md#standing-authorization) before any paid retrieval or restore.
- Confirm local/production migration parity and immutable recorded SQL.
- Run `db push --linked --dry-run` and review the exact ordered list. If unavailable, compare every production version and its recorded SQL against the repository using read-only access. Verify the live schema baseline, isolate the exact pending SQL and order, and prove that sequence on a disposable database. Stop on drift, ambiguous history or extra changes.
- Apply only the reviewed, tested list to the verified production target. A trusted migration connector may replace the CLI if it preserves migration history. Reconcile any assigned versions with the repository before another push. Never replay an applied migration.
- After applying, require parity, an empty pending list using the same checks, schema comparison, role/security checks, advisors and proportionate application smoke checks. Verify the deployed revision and affected workflows again after promotion. Remediate within the same scope and retest.
- Treat the leaked-password-protection warning and other known launch controls as their owning readiness items; do not silently waive them as part of a migration replay.

Clean up even after failure. Delete only disposable resources created for this run after verifying their identities and confirm removal. For a reused test environment, remove only this run's fixtures. Stop isolated application processes and securely remove temporary passwords, API keys, generated types and workdirs. Do not stop or modify unrelated developer servers.

### Notes replay protection rollout and retention

Ask Notes requires `20261028053807_add_notes_replay_protection.sql` and the
server-only `NOTES_REPLAY_KEYS` ring before deploying its replay-aware application.
Apply only the reviewed list authorized under [§2.2](#22-disposable-hosted-database-verification).
Provision independent random 32-byte encryption and fingerprint keys using
the format in `.env.example`; never put them in a `NEXT_PUBLIC_` variable, logs,
diagnostic records or Git. Keep the same ring across application instances.
Validate the environment, perform the database post-push checks, then promote the
approved application. Missing keys or schema fail closed rather than sending
unprotected processing requests. Old open Ask clients must refresh before sending.

Rotate by adding new key IDs while retaining old entries, then change the current
IDs. Keep previous encryption keys until at least 20 minutes after the last old-key
writer stops (15-minute cache TTL plus cleanup grace). Keep previous fingerprint
keys for at least 35 days after the last old-key writer stops. Do not remove an old
fingerprint key while retained identities still reference it. A missing key or
tampered envelope makes the result unavailable; recovery is an explicit new attempt,
not automatic resubmission. The ring supports at most 64 entries per key purpose.

Complete response envelopes are encrypted with AES-256-GCM and account/session/
chat/question/attempt-bound authenticated data. The encrypted envelope includes its
evidence manifest. Plaintext input and evidence are not diagnostic fields. Live
response reuse expires after 15 minutes, is limited to 256 KiB plaintext, and has
8 MiB/account and 64 MiB aggregate ciphertext caps. Eviction preserves identity
tombstones. Compact IDs, keyed fingerprints, status and accounting bindings expire
after 35 days; unknown old UUIDv7 IDs cannot regain ownership after pruning.
Accounting ledger retention, prices, quotas and missing-usage policy are unchanged.

`prune-notes-replay` runs every five minutes in bounded batches of 100. Check
`cron.job_run_details`, expired-cache backlog and old-identity backlog during rollout
and routine operations; no new automatic alert is claimed. Logical expiry is enforced
even if physical cleanup is delayed. Database backups can retain encrypted material
beyond live TTL; the verified project had seven daily backups and no PITR, so this is
not a promise of immediate backup erasure. Follow existing backup/key-retention policy.

After a database restore, block and drain Ask, require fresh authentication sessions,
and keep the hold for seven minutes beyond the last pre-restore admission before
reopening. This exceeds the accepted five-minute ID age plus one-minute future-clock
window; a lost recent identity must not be recreated as fresh work. A controlled
expired-cache restoration test does not establish a full managed disaster recovery
or accounting restore. Do not roll back replay metadata independently while allowing
Ask traffic. Intentional retries have distinct attempt IDs and can overlap an
interrupted original; replay protection does not promise provider cancellation or
exactly one billable call across intentional retries.

### 2.3 Story Share Image Operations

Publishing or editing verified content creates a versioned story-image job. The request finishes normally while `after()` wakes one worker attempt. The worker stores an immutable JPEG under `media/story-images/<content-id>/<render-version>.jpg`; the public story route redirects to that object and retains dynamic rendering as a write-through fallback.

Retry processing can be invoked by an authenticated admin with `POST /api/admin/story-images/process`, or by a scheduler with `GET /api/admin/story-images/process` and `Authorization: Bearer <CRON_SECRET>`. Failed jobs use bounded exponential backoff and stop after three attempts. Stale processing claims are reset after ten minutes.

After the migration is applied, preview the backfill without writes and then generate missing assets sequentially:

```bash
npm run story-images:backfill -- --dry-run
npm run story-images:backfill
```

Add `--limit <n>` for a small batch. Add `--cleanup` only when old immutable versions should be removed; cleanup keeps the current and immediately previous image version so cached redirects remain valid during rollout.

### 2.4 Email Subscription Operations

Newsletter subscription is not the same as login. Do not automatically subscribe users when they sign in.

Sendable audience:

```sql
select *
from public.email_subscription
where status = 'subscribed';
```

Future weekly email jobs must:

- include only `status = 'subscribed'` rows
- embed the per-recipient unsubscribe URL:

```text
/api/email-subscriptions/unsubscribe?token=<unsubscribe_token>
```

- stop sending to a recipient immediately after their row becomes `unsubscribed`
- preserve consent metadata (`consent_text`, `consent_version`, `subscribed_at`) for auditability

## 3. Admin Operations

### 3.1 Admin Access

Admin users sign in through `/admin-login`. Access is considered valid only when:

- the user has a Supabase session, and
- `profiles.role = 'admin'`

Useful bootstrap script:

```bash
node scripts/create-admin.mjs
```

### 3.2 Content Management

Admin tools currently cover:

- content CRUD
- featured toggles
- homepage sections
- content series
- image uploads to the `media` bucket
- audio uploads to the `audio` bucket
- insights

### 3.3 Launch Readiness and Embeddings

Content-level embeddings:

- endpoint: `POST /api/admin/embeddings/sync`
- readiness view: `GET /api/admin/embeddings/sync`
- behavior: processes verified content items that still have `embedding IS NULL`
- use when a verified item is newly published or its title, author, category, or quick mode changes

Segment-level Gemini embeddings:

- status endpoint: `GET /api/admin/embeddings/sync-segments`
- response includes coverage summary, AI readiness, and the local sync and dry-run commands
- local backfill command:

```bash
npm run embeddings:sync-segments
```

Dry run:

```bash
npm run embeddings:sync-segments -- --dry-run
```

For a bounded production preflight, add `--max-segments 5`. The local sync
waits and retries a Gemini per-minute quota response up to three times for the
same batch. A daily quota failure or repeated minute-limit failure stops the
run; rerunning later resumes from segments still missing embeddings.

This is intentionally a local trusted-machine workflow now. `POST /api/admin/embeddings/sync-segments` returns `405`.

Operator rule:

- after any verified content publish or edit, run content embeddings sync first
- then check `/api/admin/embeddings/sync-segments`
- if the response shows missing verified segments, run the local backfill command from a trusted machine
- do not treat Ask My Library as launch-ready until verified content coverage is clean
- the admin dashboard shows the same readiness state in `/admin` and `/admin/content/[id]/edit`

### 3.4 AI Narration Operations

AI narration now runs as a queued background job.

Narration provider configuration:

- `NARRATION_PROVIDER=openai` is the default; set `NARRATION_PROVIDER=fish` to use Fish Audio.
- Fish requires server-only `FISH_AUDIO_API_KEY`. The default voice is P Explainer (`328baa0bc2934199bccfe3fd2ddc19ff`); set any Production `FISH_AUDIO_VOICE_ID` override to this ID when releasing the new default.
- Fish narration uses temperature `0.7`, `top_p` `0.85`, normal speed and pitch, and the direction `[speak in a calm, grounded conversational tone, with natural pauses and understated emphasis]`. The generated pauses are retained. Final MP3 output is 128 kbps mono at 24 kHz.
- With `AUTO_GENERATE_NARRATION_ON_PUBLISH=true`, narration queues when a draft is published, including an updated version, or when new content is created as verified, provided it has no audio. Set the Production variable to `true` to enable this without changing Preview or Development. Manual narration remains available independently.
- `FISH_AUDIO_MODEL` accepts only `s2.1-pro-free` (default) or `s2.1-pro`. Unsupported names fail before calling Fish, because Fish otherwise falls back to a paid model.
- Confirm production-use rights before selecting the free model for a commercial deployment. Fish currently describes the free offer as time-limited and best-effort. A live deployment also needs these variables in the hosting environment; `.env.local` applies only to the local checkout.

Operator workflow:

- queue narration from `/admin` or `/admin/content/[id]/edit`
- let the background worker pick up queued jobs automatically
- use the persisted row status to monitor `queued`, `processing`, `ready`, or `failed`
- use the edit page only when you need the full narration detail panel or manual audio upload

Background worker:

- queue route: `POST /api/admin/content/[id]/narration`
- status route: `GET /api/admin/content/[id]/narration`
- worker route: `GET /api/admin/narration/process` for cron or external schedulers
- manual recovery route: `POST /api/admin/narration/process`
- queueing a narration job also schedules a server-side background attempt immediately after the response returns
- current production path on Vercel Hobby: there is no platform cron configured
- queued narration still runs immediately through the server-side `after(...)` handoff
- if you are deploying on a plan with scheduled jobs, point your scheduler at the same worker route instead

Optional scheduled recovery worker:

- the worker route supports cron-style invocation and drains up to 3 queued jobs before exiting
- cron auth: `Authorization: Bearer $CRON_SECRET`
- if you upgrade Vercel to Pro, restore a `vercel.json` cron for `/api/admin/narration/process`
- if you are not deploying on Vercel, use any external scheduler against the same worker route

Recovery path:

- `POST /api/admin/narration/process` drains up to 3 queued narration jobs from an authenticated admin session
- `POST /api/admin/narration/reset` marks stale `processing` jobs as failed so they can be re-queued cleanly
- `/admin` includes a `Retry Narration Jobs` control that shows active processing titles, the five most recent failures from the last 24 hours, and stale jobs that can be reset on demand. Older failed jobs remain failed on their content pages and can still be re-queued there.

If narration remains stuck in `queued`, verify:

- the initial `after(...)` background handoff is succeeding
- if you have configured a scheduler, `CRON_SECRET` is configured in production
- if you have configured a scheduler, the worker route returns `200` when invoked with the cron secret
- the selected narration provider credentials and Supabase storage credentials are healthy

If narration remains stuck in `processing`, verify:

- the row has not exceeded the 2-hour stale-processing safety window
- the admin maintenance panel identifies the current processing title and whether it is stale
- use the stale reset control if the job is clearly orphaned
- stale `processing` rows are automatically failed the next time the narration worker or per-item narration status route touches them

### 3.5 Request Notification Operations

Request-board published emails are transactional notifications, separate from weekly newsletter consent.

Flow:

- when an admin changes a request from a non-published status to `published` and links published content, voters are queued in `content_request_notifications`
- submitters are included because request submission automatically creates a vote
- queueing is idempotent with a unique `(request_id, user_id, type)` constraint
- the admin action schedules an immediate background processing attempt after the response returns
- recovery worker route: `GET /api/admin/request-notifications/process` for cron or external schedulers
- manual recovery route: `POST /api/admin/request-notifications/process` from an authenticated admin session
- cron auth: `Authorization: Bearer $CRON_SECRET`

Required provider configuration:

- `RESEND_API_KEY`
- `REQUEST_NOTIFICATION_FROM_EMAIL`
- verified sending domain in Resend for the configured sender address

Recipient controls:

- users can turn request-published emails on or off from `/settings`
- each email includes a direct opt-out link for request-published notification emails
- this preference does not subscribe or unsubscribe the user from weekly newsletter emails

If notifications remain queued, verify:

- the request has a linked `published_content_id`
- the recipient has a profile email
- `RESEND_API_KEY` and `REQUEST_NOTIFICATION_FROM_EMAIL` are configured
- the Resend sending domain is verified
- if you have configured a scheduler, `CRON_SECRET` matches the cron caller

### 3.6 AI Usage Quotas

Authenticated AI **dispatch attempts** share one quota across Ask My Library, Ask These Notes, and signed-in Author Chat:

- 20 attempts per UTC day
- 100 attempts per UTC week (Monday boundary)
- 300 attempts per UTC month

`AI_DAILY_MESSAGE_LIMIT`, `AI_WEEKLY_MESSAGE_LIMIT`, and `AI_MONTHLY_MESSAGE_LIMIT` override these defaults with positive integers. All instances must use the same limits; a rolling configuration change is not a simultaneous budget change.

Admission occurs after authentication, validation, and configuration checks, immediately before the first provider phase. Stored answers and fixed clarifications that make no provider request bypass admission. Embedding/selection and a later generation within the same request consume **one** unit. Admitted failures, cancellations, quotations, and abstentions retain that unit. This is an admission budget, not a measure of successfully delivered answers or provider billing. A cancellation, crash, or lost database response between admission and dispatch can conservatively consume a unit without a provider call. An ambiguous database result fails closed and is not automatically retried.

`public.admit_ai_usage` is a service-role-only, security-invoker RPC. The server supplies the verified account, feature, and configured limits. A transaction-scoped account lock serializes admission; one filtered-count query checks all three windows, then the transaction inserts the usage row. The clock is read after lock acquisition. Read-committed isolation is required. Lock waits are bounded to three seconds; the server bounds the RPC to ten seconds. Database errors prevent provider dispatch.

Rows remain in `public.ai_message_usage`, preserving historical usage and existing exports. Its insert trigger takes the same account lock, so legacy direct inserts committed while a new request waits are visible to that request. Existing browser ownership policies/grants are unchanged for additive rollout compatibility; they cannot invoke admission or alter/delete usage. Do not claim atomic provider admission for the previous application build: migrate first, deploy the new three-route implementation, and let old in-flight requests drain before verification. A rollback to old application code restores its old admission limitation.

Guest Author Chat retains its existing burst limiter. Global/guest budgets, provider spend caps, and a kill switch remain finding #22; this change does not claim to solve those controls. Higher quotas may justify aggregate counters after measured query latency warrants them.

### 3.7 AI identity and burst limits (#21)

The three interactive AI routes use `aiRateLimit` before quota/provider work.
Authenticated accounts have **10 attempts/minute per route**, independent of IP.
Guest Author Chat has **3 attempts/10 minutes per network address**. A separate
**60 attempts/minute network bucket shared across all three routes** limits account
rotation. Rejected account/guest attempts still consume the network bucket. These
are request bursts, not the durable provider-attempt quota in section 3.6.

Production ingress is Vercel: only `x-vercel-forwarded-for`, with `VERCEL=1` in the
server environment, supplies the network address. Client-supplied Cloudflare,
`x-real-ip`, and ordinary forwarding headers are ignored by this AI policy.
See [Vercel's header contract](https://vercel.com/docs/headers/request-headers).
IPv4/IPv6 are validated, equivalent IPv6 forms are canonicalized, and IPv4-mapped
addresses share the IPv4 bucket. Redis receives a SHA-256 network identifier;
this is pseudonymization, not anonymization. No diagnostic IP endpoint is exposed.

Missing/invalid hosted identity, Redis failure, and Upstash's timeout-success
response fail closed with `503 RATE_LIMIT_UNAVAILABLE` and `Retry-After`. Exhausted
buckets return `429 RATE_LIMITED`. Author Chat accepts a genuine missing session
as guest, but does not downgrade other authentication errors into guest admission.
Existing private-route authentication/session checks remain in place.

The public domain must point directly to Vercel. An additional upstream proxy can
collapse clients into its network bucket; review ingress and rerun the hosted proof
before changing that topology. Production on another hosting platform is refused
until its trusted ingress is explicitly implemented. Non-production fixtures may
use `x-forwarded-for` or the shared `local-unknown` bucket. A local **production**
build used for controlled smoke tests must deliberately simulate Vercel's environment
and injected header; this is test setup, never evidence of a real proxy boundary.

Shared networks can hit the 60/minute guard collectively. Monitor existing
`ai_rate_limit_exhausted` / `rate_limit_unavailable` signals before adjusting it.
This is not complete bot/DDoS protection or a global spending cap; changing real
network addresses can avoid a network bucket. #22's global/guest budgets remain open.
No database or provider settings change. Rollback is an application rollback;
Redis keys expire naturally. Do not flush shared Redis or disable protection.


## 4. Deployment

### 4.1 App Hosting

The Next.js app is intended for Vercel deployment.

Build command:

```bash
next build
```

### 4.2 Production Environment Expectations

At minimum, production needs:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_KEY`
- `NEXT_PUBLIC_SITE_URL`
- AI provider keys used by your deployment

For rate-limited routes in production:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

For admin access control in production:

- `ADMIN_ALLOWED_IPS`

`ADMIN_ALLOWED_IPS` is a comma-separated list of IPv4 or IPv6 addresses that may access `/admin-login`, `/admin/*`, and `/api/admin/*`. The app-level proxy in `proxy.ts` is the source of truth for admin path network access. Vercel Firewall rules may be added as defense in depth, but they are not a replacement for `ADMIN_ALLOWED_IPS` unless this runbook and launch validation are updated to verify that alternative control explicitly.

For anonymous reading analytics in production:

- `ANONYMOUS_ACTIVITY_SECRET`

`ANONYMOUS_ACTIVITY_SECRET` signs server-issued anonymous visitor tokens. Anonymous reading activity is accepted only when the visitor ID and token match, and the activity route additionally verifies that the content item is published and not deleted before updating aggregate analytics.

Important distinction:

- in development, the rate limiter can fall back to in-memory
- in production, most protected routes fail closed if Upstash is unavailable
- low-risk browse/personalization endpoints use best-effort rate limiting instead
- in non-production, unset `ADMIN_ALLOWED_IPS` leaves the admin IP gate open for local development
- in production, unset `ADMIN_ALLOWED_IPS` makes admin paths return a generic `404`

### 4.3 Preflight Environment Validation

Before a production deploy, verify:

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set
- `SUPABASE_SERVICE_KEY` is set
- `NEXT_PUBLIC_SITE_URL` is a valid production URL
- `AI_PROVIDER`, `AI_MODEL`, and `AI_COMPLEX_MODEL` match the intended generation setup
- at least one of `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is present
- `GEMINI_API_KEY` is present for retrieval and embedding sync
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are present in production
- `ADMIN_ALLOWED_IPS` is present and contains the operator IP addresses allowed to reach admin paths
- `ANONYMOUS_ACTIVITY_SECRET` is present for signed anonymous reading activity tokens
- if you have a scheduled narration worker, `CRON_SECRET` is present and matches the cron caller

Recommended validation steps:

```bash
npm run validate:launch-env
npm run lint
npm test
npm run build
HEALTH_CHECK_SECRET=... npm run check:deployment-health -- --url https://<your-production-domain>
```

If you want to validate a file instead of the current process environment, make the source explicit:

```bash
npm run validate:launch-env -- --env-file .env.local
```

Then confirm `/api/health` reports `ok` and `/api/admin/launch-readiness` is clean in the admin panel:

```bash
curl https://<your-production-domain>/api/health
curl -H "Authorization: Bearer $HEALTH_CHECK_SECRET" https://<your-production-domain>/api/health
```

The unauthenticated health response is intentionally a shallow liveness check. It does not validate environment configuration or query Supabase. Detailed readiness requires `HEALTH_CHECK_SECRET`; the database probe is cached briefly, concurrent probe refreshes are collapsed into one in-flight request per process, and slow probes fail fast as degraded. The launch-readiness endpoint is admin-only. Use `/admin` as the operator surface for that check.

If you wrap these checks in automation, keep the same order: env check, lint, test, build, health, admin readiness.

Then trigger one handled server error and one browser error in preview/staging and confirm both appear in Sentry. Browser boundary errors call `Sentry.captureException()` from `app/error.tsx` and `app/global-error.tsx`; API failures are captured through the shared `logApiError()` helper.

#### CI Security Gates

Production deploys require the GitHub Actions `Security Validation` job from `.github/workflows/security.yml` and the `validate` job from `.github/workflows/ci.yml`.

Enforcement was configured and read back on 2026-07-15:

- GitHub ruleset `18984223` applies to `main`, has no bypass actors, requires a pull request and strict up-to-date `validate` and `Security Validation` checks, and blocks deletion and force pushes.
- Vercel Deployment Checks import those exact two GitHub check names with Production behavior. Vercel must not promote the deployment to production until both have passed.

The first normal gated release completed on 2026-07-15. Pull request #14 remained blocked while required checks were pending or failing, and Vercel withheld the ready build from all production aliases after the first `validate` failure. The aliases moved only after the failed-job rerun succeeded. Exact check, merge, build-readiness, and first-observed promotion timestamps are recorded under DB-004 in [`DATABASE_PRODUCTION_READINESS.md`](./DATABASE_PRODUCTION_READINESS.md).

For every later production release, investigate rather than bypass a missing or failed required check. Do not manually assign production aliases before both checks pass. If either required check is renamed, update and reverify the GitHub ruleset and Vercel Deployment Checks together before merging the workflow change.

The PR/push security gate runs without production database credentials:

```bash
npm run security:audit
npm run validate:launch-env
npm run test:security
SUPABASE_LOCAL=1 npm run security:function-acls
SUPABASE_LOCAL=1 npm run security:admin-rpc-acls
SUPABASE_LOCAL=1 npm run security:embedding-table-reads
SUPABASE_LOCAL=1 npm run security:storage-bucket-listing
SUPABASE_LOCAL=1 npm run security:analytics-rls
```

In CI, the workflow starts a local Supabase stack and resets it before SQL drift checks. That makes the check validate the schema produced by the PR migrations instead of stale production state, and it avoids exposing production database credentials to pull request runners.

The scheduled/manual `Supabase Advisor Audit` job uses these GitHub secrets when configured:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`

Supabase advisor results are an audit signal, not the real-time PR blocker, because advisor findings can lag behind schema changes. Exact accepted advisor findings are tracked in `scripts/supabase-security-advisor-allowlist.json`; unallowlisted `WARN` and `ERROR` findings fail the advisor audit when that job runs.

#### Production Verification Checklist

Before production promotion, an approved operator must run the full checklist from an allowed network against the exact, independently verified HTTPS deployment origin. Use production smoke credentials only on `https://www.netflux.blog` or a deployment explicitly approved to receive them; use separate credentials for unrelated previews.

```bash
npm run verify:production -- --env-file <production-env> --base-url https://<deployment-domain>
```

The command runs the production dependency audit, launch env validation, remote migration version and recorded SQL comparison, Supabase advisors, direct Supabase SQL security checks, lint, typecheck, unit/security tests, build, and Playwright smoke tests.

Required production verification environment:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_URL`
- `HEALTH_CHECK_SECRET`
- `SMOKE_ADMIN_EMAIL`
- `SMOKE_ADMIN_PASSWORD`
- `SMOKE_READ_PATH`, set to a known public `/read/...` or `/preview/...` pathname, without a query or fragment
- The real production launch configuration required by `npm run validate:launch-env`, supplied through the approved operator environment or env file

For **live** verification in GitHub Actions, dispatch `Security Gates` from protected `main` and set `base_url` to `https://www.netflux.blog`. Leave the input empty to skip all three production jobs. First verify the production alias points to the intended release commit. A successful run checks the site currently serving that alias and cannot by itself establish which revision is live.

1. Set the non-sensitive repository variable `SMOKE_READ_PATH` to a known public read or preview pathname. The `production-public` job validates the origin and path, scans for secrets and exercises public pages without production credentials.
2. The `production-database` job checks migration parity, SQL permissions and Supabase advisors after the public checks pass. Store `PRODUCTION_VERIFY_SUPABASE_DB_URL`, `PRODUCTION_VERIFY_SUPABASE_ACCESS_TOKEN` and `PRODUCTION_VERIFY_SUPABASE_PROJECT_REF` only in the `production-database` environment.
3. After both jobs pass, `production-verification` checks admin login and detailed health. Store `PRODUCTION_SMOKE_HEALTH_CHECK_SECRET`, `PRODUCTION_SMOKE_ADMIN_EMAIL` and `PRODUCTION_SMOKE_ADMIN_PASSWORD` only in the `production-verification` environment.

**Private repository verification.** GitHub Pro does not provide required environment reviewers for private repositories. With private, internal or missing visibility, the live dispatch runs only public smoke and reports outstanding operator checks. A green public smoke result alone does not complete release verification. Run the operator command above on the reviewed release commit from an approved network, with the environment file outside the checkout. Record the revision, target, migration parity, SQL, advisor and authenticated results without credentials. Keep protected credentials out of repository secrets. Verify branch protections and the operator procedure again before changing visibility.

Before enabling credentialed live dispatch on a public repository, provision both environments in GitHub, restrict deployments to `main`, require an independent reviewer, disable self-review and verify the protections and secret scopes. Workflow names alone do not configure these rules. Check existing secret consumers before retiring duplicate credentials. If the environments are unavailable, use the approved operator procedure. Live dispatch supplements the required CI jobs and the exact-deployment checklist above.

Full CI and nightly runs also execute `npx playwright test --config=playwright.compiled.config.ts` after `npm run build` with disposable local Supabase data. Install Chromium, WebKit and OpenSSL first. This suite runs the landing and Browse, Preview and Read journeys against `next start` on `127.0.0.1:3100`. A test-only HTTPS listener at `https://127.0.0.1:3443` forwards to that server with a disposable certificate so browsers can enforce the production content security policy. Only the compiled test configuration accepts this self-signed certificate. It ignores `PLAYWRIGHT_BASE_URL` and refuses to reuse a running server. The existing development-server matrix runs separately. Both HTML reports are retained as workflow artifacts.

Admin path protection must be validated two ways: unauthenticated `/admin` access must redirect or be denied by the platform, and an admin smoke account from an allowed network must reach the dashboard. The browser smoke checks that the admin form renders, uses a no-redirect POST to the form's actual login API, and visits `/admin` with the returned session. It deliberately does not type credentials into or submit the browser form. The authorized detailed-health request also refuses redirects and must show database readiness. If the platform intentionally blocks the GitHub runner IP, use the approved operator procedure from an allowed network before promotion.

#### Security Observability

Runtime security telemetry uses structured server logs as the complete event stream and throttled Sentry warning events for alert-grade summaries. The telemetry contract intentionally excludes raw IPs, hashed IPs, unsubscribe tokens, chat prompts, model responses, request bodies, cookies, authorization headers, API keys, and Supabase access tokens.

Admin route protection emits server-side security telemetry at both layers:

- `proxy.ts` emits edge-safe structured logs for admin IP gate blocks, unauthenticated protected admin access, and authenticated non-admin access. This layer intentionally logs to `console.warn` only because it runs in the Edge/proxy runtime.
- `/api/admin-login` handles admin password sign-in server-side, applies a strict login attempt rate limit, emits `admin_auth_failure` telemetry for failed attempts, and never logs credentials or raw Supabase auth payloads.

Recommended Sentry issue alerts:

- `security_signal=admin_auth_failure`: alert when repeated failures exceed the normal admin login pattern, for example 5 events in 10 minutes.
- `security_signal=invalid_unsubscribe_token`: alert on repeated malformed unsubscribe attempts, for example 10 events in 10 minutes.
- `security_signal=ai_rate_limit_exhausted`: alert on repeated AI/chat rate-limit exhaustion, for example 10 events in 10 minutes.
- `security_signal=ai_quota_exhausted`: lower-severity abuse/cost review signal.

High-volume events are throttled before Sentry capture on a best-effort, per warm runtime instance basis. Serverless cold starts and concurrent function instances can still produce more than one Sentry event per logical throttle window, so use Sentry as an alert-grade summary channel and use the structured server log stream for exact event counts and forensic review. Correlate app telemetry with CDN/WAF logs by `request_id`; do not add raw or hashed IP addresses to Sentry context.

Supabase advisor regressions are monitored by the scheduled/manual `Supabase Advisor Audit` GitHub Actions job, not runtime telemetry. Configure repository or team notifications so a failed `supabase-advisor-audit` job pages the security owner for review.

#### CSP Violation Reporting

Production CSP includes `report-uri /api/security/csp-report` and `report-to csp-endpoint`. The same-origin report endpoint rate-limits ingestion, strips query strings and raw script samples, and sends sanitized `CSP violation` warning events to Sentry.

To verify reporting after deploy, send a controlled report and confirm a sanitized Sentry event appears:

```bash
curl -X POST https://<your-production-domain>/api/security/csp-report \
  -H "Content-Type: application/csp-report" \
  --data '{"csp-report":{"document-uri":"https://<your-production-domain>/test?secret=redacted","violated-directive":"script-src","effective-directive":"script-src","blocked-uri":"inline","source-file":"https://<your-production-domain>/page?token=secret","line-number":1,"column-number":1,"script-sample":"sensitive inline sample"}}'
```

Expected response: `204 No Content`. The Sentry context must not include `original-policy`, raw `script-sample`, query strings, tokens, or other sensitive payload details.

#### CSP Inline Script Hardening Trial

Production responses also include a `Content-Security-Policy-Report-Only` trial policy for item 11. The report-only policy removes script `unsafe-inline` with `script-src 'self';` while the existing enforcing policy remains unchanged until staging/production reports prove that Next.js, Sentry, PostHog, Vercel Analytics, and Speed Insights still work under stricter enforcement.

After deploying to preview or staging, inspect the headers:

```bash
curl -I https://<your-production-domain>/ | grep -i "content-security-policy"
```

Expected:

- `Content-Security-Policy` is still the enforcing compatibility policy.
- `Content-Security-Policy-Report-Only` includes `script-src 'self';` and does not include script `unsafe-inline`.
- Both policies keep `report-uri /api/security/csp-report` and `report-to csp-endpoint`.

Review Sentry warning events tagged `source=csp`. Do not remove script `unsafe-inline` from the enforcing policy until report-only traffic is clean or each remaining violation has an accepted mitigation. If nonce CSP is required, validate the ISR/dynamic-rendering tradeoff route-by-route before rollout.

#### Sentry Deployment Status

Completed on 2026-06-18.

Verified:

- Vercel production exposes `NEXT_PUBLIC_SENTRY_DSN`; `/api/health` reports `error_reporting: "ready"`.
- Local launch environment validation passes with `NEXT_PUBLIC_SENTRY_DSN` configured.
- A controlled API/server event reached Sentry through `logApiError()`: `Netflux Sentry API verification event`.
- A controlled browser boundary event reached Sentry through `app/error.tsx`: `Netflux Sentry browser boundary verification event`.
- Browser events used the same-origin Sentry tunnel at `/error-monitoring`, keeping the current CSP compatible.

### 4.4 Metadata and Web Surfaces

These routes/files are generated from runtime configuration:

- `app/manifest.ts`
- `app/robots.ts`
- `app/sitemap.ts`

### 4.5 Supabase Elevated-Key Rotation and Emergency Recovery

This procedure covers the server-only Supabase credential stored as `SUPABASE_SERVICE_KEY`. The application keeps that environment-variable name for compatibility, but its value should be a named `sb_secret_...` API key rather than the legacy JWT-based `service_role` key. Supabase supports both concurrently, so routine migration and rotation can be completed without changing database schema or interrupting valid user sessions.

Do not confuse these independent credentials:

| Credential | Repository name | Purpose | Rotation path |
| --- | --- | --- | --- |
| Supabase secret API key | `SUPABASE_SERVICE_KEY` | Server-side Data API, Auth admin, RPC, and Storage access with `service_role` privileges and RLS bypass | Create a replacement named `sb_secret_...`, update every backend consumer, verify, then delete the old secret or disable the legacy key |
| Public API key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser and user-scoped server clients governed by RLS | Migrate separately from legacy `anon` to a publishable key; requires a new frontend build |
| Management API token | `SUPABASE_ACCESS_TOKEN` | CLI/advisor and project-management operations | Create a replacement personal access token, update CI/operator custody, verify, then revoke the old token |
| Database connection credential | `SUPABASE_DB_URL` | Direct SQL production verification | Reset or replace the database password/connection credential, update only approved operator/CI consumers, and retest direct plus pooler paths |
| Auth JWT signing key | Not stored by this application | Signs user access tokens | Follow the separate Supabase signing-key standby, rotation, expiry, and revocation workflow; never rotate it as part of a routine API-secret change |

Current consumer inventory and rollout state, verified without recording values on 2026-07-27:

- `lib/supabase/admin.ts` is the single application constructor for elevated access. It reads `SUPABASE_SERVICE_KEY` only in server code and disables session persistence and refresh behavior.
- Vercel project `netflux` defines `SUPABASE_SERVICE_KEY` only for Production. Production uses the dedicated Supabase secret key `vercel_production_20260727`; Preview and Development omit elevated access and fail closed. The production deployment for reviewed main commit `0947254` was rebuilt as `dpl_DXv2HThaTF4rmftnKGeGd4zTja2q`, reached `READY`, received the public aliases, and passed shallow health, detailed readiness, database-connectivity, and no-match privileged-RPC probes.
- The trusted local `.env.local` contains the required Supabase variable names. Local copies must be updated manually on each approved operator machine and must never be committed.
- `.github/workflows/security.yml` does not need `SUPABASE_SERVICE_KEY` for the manual live production job. See the [production verification checklist](#production-verification-checklist) for its separate environment-only SQL, advisor, and smoke credentials. The 2026-07-26 inventory does not establish the job's current GitHub configuration.
- The repository contains no Supabase Edge Function implementation. Before every rotation, still inspect the Supabase Dashboard for externally configured Edge Functions, Database Webhooks, Vault entries, and integrations that are not represented in Git.
- The legacy JWT-based `service_role` key remains enabled as a rollback and approved-local-consumer safeguard. Do not disable it until local/operator copies, immutable older deployments, and any Dashboard-only consumers have been audited or migrated. Its continued availability does not restore the Vercel Preview/Development environment-variable scopes removed on 2026-07-27.

Official references:

- [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)
- [Migrating to publishable and secret API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)
- [Supabase JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)

#### Routine zero-downtime rotation

Use this sequence for planned migration from the legacy `service_role` key or rotation of a non-compromised `sb_secret_...` key:

1. Assign an operator and reviewer, choose a low-traffic window, and record the current production deployment SHA, shallow/detailed health status, key **name or identifier only**, and consumer inventory. Never record the key value or a recoverable fingerprint.
2. In Supabase **Settings > API Keys**, create a named secret key such as `vercel-production-YYYYMMDD`. Do not disable or delete the old working key yet. Prefer one key per backend component so later compromise has a smaller rotation scope.
3. Validate the new key from a trusted workstation against a read-only or no-match service-role path. Do not paste it into a command argument, shell history, issue, chat, log, screenshot, or repository file.
4. In Vercel, replace `SUPABASE_SERVICE_KEY` for **Production only** and keep it marked sensitive. The Dashboard is preferred. If the CLI is used, allow its secure interactive prompt rather than passing `--value`:

   ```bash
   npx vercel env add SUPABASE_SERVICE_KEY production --force --sensitive
   ```

5. Remove the production credential from Preview and Development only after those scopes have a non-production replacement or the team has accepted that elevated preview/development operations will fail closed:

   ```bash
   npx vercel env rm SUPABASE_SERVICE_KEY preview
   npx vercel env rm SUPABASE_SERVICE_KEY development
   ```

6. Do not add this application service key to GitHub for manual live production verification or for pull-request jobs. The manual job uses only the environment-scoped credentials in the [production verification checklist](#production-verification-checklist).

7. Update approved local/operator copies. Never use `vercel env pull` without first preserving unrelated local-only values because it replaces the destination file.
8. Rebuild/redeploy the current known-good production commit so the new environment value reaches a new deployment. Confirm that the commit already passed `validate` and `Security Validation`; do not promote an unchecked commit merely to rotate a key.
9. Complete the verification checklist below. Keep the old key active while diagnosing any failure and roll back the deployment environment if necessary.
10. After every consumer passes and monitoring is clean, delete the superseded `sb_secret_...` key. For a completed legacy migration, use the Dashboard last-use information and consumer inventory before disabling the legacy `service_role` key. Deletion is irreversible.
11. Record the deployment SHA, new key identifier, consumer update times, verification evidence, old-key deletion/disable time, operator, and reviewer. Never record secret values.

#### Verification checklist

Require all of the following before retiring the previous key:

- `npx vercel env ls production` shows the expected variable and Production scope without exposing its value.
- The new Vercel deployment uses the previously approved commit SHA and has passed the required GitHub/Vercel gates.
- Shallow `/api/health` returns HTTP 200, and detailed health reports `supabase_admin: "ready"` with no new issue.
- A genuinely allowlisted admin session loads `/admin` and `/api/admin/launch-readiness`; this is the primary proof that the elevated client can query production.
- A syntactically valid no-match newsletter/request-notification unsubscribe call returns its normal generic response. This exercises the server-controlled service-role RPC without creating a subscription or disclosing whether a token exists.
- If narration or request-notification workers are enabled, perform one controlled no-work invocation and confirm there is no authentication error or unintended write.
- Vercel logs, Supabase API/Auth/Postgres logs, and Sentry show no new `401`, `403`, `Invalid JWT`, elevated RPC failure, or unexplained 5xx pattern.
- Run the proportionate production verification checklist. If GitHub credentials are not configured, run it from an approved operator environment rather than weakening the workflow or copying production secrets into a PR context.

The detailed health endpoint validates that the elevated variable is present but its database connectivity probe uses the public client. It is therefore necessary but not sufficient; the authenticated admin/readiness or no-match RPC proof is required.

#### Emergency compromise procedure

Treat a leaked secret API key or legacy `service_role` key as full production-data access because the credential bypasses RLS.

1. Declare an incident, stop nonessential deployments, record when and where exposure was discovered, and identify the affected key by name only. Preserve relevant logs without copying the secret.
2. If active abuse is occurring or data integrity is at immediate risk, delete the compromised `sb_secret_...` key first and accept temporary privileged-route/worker failure. Otherwise create and deploy the replacement first, then delete the compromised key immediately after the minimum verification succeeds.
3. Replace the credential in Vercel Production, approved CI/operator custody, and any Dashboard-only Edge Function, webhook, Vault, or integration consumer. Remove it from Preview/Development rather than propagating the production key.
4. Redeploy the last known-good production SHA, run the verification checklist, and monitor privileged endpoints and background workers.
5. Review Supabase API/Auth/Postgres logs, Vercel logs, Storage activity, admin mutations, Auth user changes, and security telemetry from the earliest possible exposure through revocation. If integrity is uncertain, compare against the latest verified database and independent Storage recovery point before repairing anything.
6. Rotate any other credential that shared the same file, machine, log, screenshot, or deployment surface. Revoke lost Supabase Management API tokens and reset exposed database credentials through their separate procedures.
7. If the legacy JWT secret itself may be compromised, escalate to a separate Auth signing-key incident. Migrating or revoking signing keys can affect user JWT trust; follow the standby/rotate/expiry/revoke process and the documented emergency-revocation behavior rather than improvising a service-role-only rotation.
8. Record the incident timeline, affected components, revoked key identifier, evidence reviewed, recovery actions, and any unexplained data change. Keep values and raw authorization material out of the record.

#### Rollback and hard stops

- Before deletion, a non-compromised previous key is the rollback point: restore it to the affected backend scope, redeploy the same known-good SHA, and diagnose the replacement offline.
- After a key is deleted, it cannot be restored. Recovery means creating another secret key, updating consumers, and redeploying.
- Never restore a known-compromised key merely to recover availability.
- Stop if the new deployment cannot complete an elevated admin/RPC proof, an unexpected consumer still uses the old key, Preview/Development would retain the production key, or logs show unexplained privileged activity.
- Do not rotate the legacy JWT secret, Auth signing keys, database password, public API key, and secret API key as one batch. Their blast radii and rollback mechanisms differ.

## 5. Troubleshooting

### 5.1 `Missing Supabase environment variables`

Check:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_KEY`

### 5.1.1 Email code sign-in sends a link instead of a code

The application requests a passwordless email OTP and verifies the entered code at `/api/auth/otp/verify`. The delivery format is controlled in the hosted Supabase dashboard, not this repository.

1. Open **Authentication → Email Templates → Magic Link**.
2. Replace the confirmation-link content with a simple branded email that includes `{{ .Token }}` (the email OTP), for example: “Your Netflux sign-in code is: `{{ .Token }}`.”
3. Save the template and request a new sign-in email from `/login` using a non-team inbox.
4. Enter the received code in the same browser where sign-in was started. It should create a session and redirect to the requested page.

Do not include a clickable `{{ .ConfirmationURL }}` in this template: link scanners and a different browser/device can consume or break a link-based flow. Keep the custom SMTP sender configured, email tracking disabled for authentication mail, and enforce the Supabase email rate limit before a public launch.

### 5.2 Public pages show no content

Check:

- content status is `verified`
- `deleted_at` is null
- migrations and RLS policies are applied
- ISR cache has revalidated or the page was revalidated by admin actions

### 5.3 Admin routes redirect or return 401/403

Check:

- active Supabase session
- `profiles.role = 'admin'`
- auth callback flow is working for the current site URL / forwarded host

### 5.4 Chat routes fail

Check:

- `ANTHROPIC_API_KEY` for default generation
- `GEMINI_API_KEY` for library retrieval embeddings and sync
- `OPENAI_API_KEY` only if you expect fallback generation

### 5.4.1 Interactive AI spending controls (#22)

Approved on 27 September 2026 (USD). These control Netflux's provider spending;
they are not charges billed to users and are not a daily subscription fee.

| Control | Approved allowance |
| --- | --- |
| All interactive AI users combined | $5 per UTC day |
| All guests combined | $1 per UTC day, included within the $5 total |
| Each guest network/IP | 5 requests per UTC day, also subject to shared budgets and burst limits |
| Each signed-in account | 20 requests/day, 100/week, 300/month, shared across the three AI features |

There is no individual dollar allowance for signed-in accounts. Guests sharing a
network share its request allowance. If guests exhaust their $1 pool, signed-in
accounts can continue within the remaining global allowance. Exhausting the global
pool blocks new provider admissions for everyone; ordinary browsing/reading remains
available. Daily allowances reset at 00:00 UTC (08:00 Singapore time).

Unused allowance is not charged or carried forward. $5/day represents a nominal
$150 allowance over 30 days for the covered features, not a promised invoice maximum.
Provider credit availability is independent: exhausted credits or provider billing
limits can reject a request even when Netflux's allowance remains. Resetting Netflux's
allowance does not top up provider credits. No automatic credit purchase is configured
by this feature.

To change the approved policy, review the new amounts, then update this singleton
through a server/operator connection. This is the currently approved configuration:

```sql
UPDATE private.ai_spend_policy
SET enabled = true,
    daily_limit_microusd = 5000000,
    guest_daily_limit_microusd = 1000000,
    guest_daily_requests = 5
WHERE singleton
RETURNING enabled, daily_limit_microusd, guest_daily_limit_microusd, guest_daily_requests;
```

Do not reset usage counters when changing a ceiling. Raising a ceiling makes only the
additional budget available; lowering it below already-accounted usage blocks further
admissions. Account request limits are configured separately by the server variables
`AI_DAILY_MESSAGE_LIMIT`, `AI_WEEKLY_MESSAGE_LIMIT`, `AI_MONTHLY_MESSAGE_LIMIT`; their
production values currently use the defaults shown above. Record approved changes
here and in the release checkpoint.

The migration creates a disabled policy. Before the application release, explicitly
set approved ceilings in `private.ai_spend_policy` using the production database
operator connection (not a browser client). Amounts are integer micro-USD:
1 USD = 1,000,000 micro-USD. `guest_daily_limit_microusd` is shared by **all** guests
within the global ceiling; `guest_daily_requests` applies per trusted network/day.
Only enable after reviewing the effective values. The current rollout decision and
release evidence are in [the retrieval checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md).

Immediate kill switch, effective for the next provider admission without redeploying:

```sql
UPDATE private.ai_spend_policy SET enabled = false WHERE singleton;
```

Already admitted calls can finish and settle. The switch does not cancel provider
requests already sent. The same policy-row lock serializes admissions and switch
updates; allow for the short in-flight transaction. Missing policy, database errors,
unreviewed model pricing and ambiguous admission fail closed before provider work.

Read-only operational inspection:

```sql
SELECT * FROM private.ai_spend_policy;
SELECT * FROM private.ai_spend_daily_totals ORDER BY day DESC LIMIT 7;
SELECT day, provider, model, count(*) AS calls,
       count(*) FILTER (WHERE cost_microusd IS NULL) AS retained_reservations
FROM private.ai_spend_operations
GROUP BY day, provider, model ORDER BY day DESC LIMIT 30;
SELECT jobname, active FROM cron.job WHERE jobname = 'prune-ai-spend';
```

`charged_microusd` includes settled estimates **and outstanding reservations**.
A UTC date rollover opens the next daily allowance; settlement refunds the original
admission date. The policy does not reset account quotas or network rate limits.
An account dispatch attempt may remain counted if later budget admission fails.
The server returns 429 with a retry interval for exhausted allowances, or 503 for
disabled/unavailable controls; neither means there are no matching notes.

Reservations use full model input limits plus the configured output cap. They can
refuse work while another request holds budget, or when the remaining budget cannot
fit the conservative reservation. Missing/invalid usage, interrupted streams and
provider failures retain the reserve; do not manually refund uncertain operations.
Gemini embedding reservations stay charged because reliable billed usage is absent.
An actual reported overrun increases recorded cost and disables the policy. Investigate
pricing, model configuration and request options before re-enabling; do not simply
zero counters. Unknown model IDs require reviewed pricing before admission.

These estimates cover interactive `/api/chat`, `/api/chat/notes`, and
`/api/chat/author` calls only, excluding taxes, currency conversion, other API-key
consumers, indexing, offline evaluations and admin generation. No automatic SDK retry
is allowed under a single reservation. No content or account IDs are stored. Guest
hashes are pseudonymous, not anonymous; hourly bounded cleanup removes operational
records older than 35 UTC days while retaining non-identifying daily aggregates.

Pricing reviewed 27 September 2026: [Haiku/Sonnet](https://platform.claude.com/docs/en/about-claude/pricing),
[GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini),
[Gemini embedding](https://developers.googleblog.com/en/gemini-embedding-available-gemini-api/).
The allowlist in `lib/server/ai-spending.ts` must be reviewed when changing model,
pricing tier, caching writes, tools, output limits or provider retry behavior.

### 5.5 Rate-limited routes fail only in production

Check:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

If those are missing, production behavior is expected to be stricter than local development.

### 5.6 Backup and Restore Drill

Check retention and available recovery points using free metadata first. Before retrieving a backup, creating a restore target or starting a restore, apply the [standing cost and data safeguards](../AGENTS.md#standing-authorization). A free metadata check does not prove restore success.

Use the approved [DB-003 recovery policy](./DATABASE_PRODUCTION_READINESS.md#recovery-objectives-and-retention-policy). The latest recorded policy decision is 2026-08-25: Pro daily backups support the accepted 24-hour database RPO; PITR and recurring off-platform copies are deferred. A retained Pro-backup restore proving the four-hour service RTO and proportionate alert delivery remain open. The July local restore below does not close that Pro-backup proof.

Run one backup and one restore drill before launch:

- confirm the database backup/export path you will actually use in production
- restore that backup into a disposable environment
- verify public browse, admin login, and one representative content item after restore
- verify the restore does not break `profiles.role = 'admin'`, content visibility, or embedding coverage

Record:

- where the backup was taken from
- where it was restored
- who ran the drill
- what failed, if anything

#### Historical backup and restore evidence

The following records retain the procedure and outcome as executed on each date. They do not establish present-day backup freshness or instruct an operator to replay a completed migration. July launch requirements were superseded by the [2026-08-25 recovery decision](./DATABASE_PRODUCTION_READINESS.md#decision-log); only the current policy and unresolved proof above govern the next recovery work.

#### 2026-07-15 restore drill record

- **Source:** DB-002 production logical backup created at `2026-07-15T06:13:25Z` in `~/.codex/backups/Lifebook/db002-production-20260715T061325Z` plus the independent Storage copy in `~/Backups/Netflux/2026-07-14-db001-pre-repair/storage`.
- **Destination:** isolated local Supabase stack created from the repository in the clean CI worktree; no production service was mutated.
- **Operator:** Codex, acting under repository-owner authorization.
- **Integrity:** the recorded SHA-256 values for `roles.sql`, `schema.sql`, and `data.sql` matched. All 981 Storage object hashes passed, and the copy matched production at 246 `audio` files, 735 `media` files, and 1,146,837,837 total bytes.
- **Restore method:** replay current repository migrations with Supabase CLI `2.109.1`, clear only data tables in the disposable database while preserving platform migration metadata, restore `roles.sql` and `data.sql` as the local platform administrator, then compare recovery invariants with the backup and live production baseline.
- **Recovered invariants:** 422 visible content items, 4,088 embeddings with zero orphaned segment references, 79 highlights across 43 segment IDs with zero orphans, nine Auth users, one admin profile, and 981 Storage metadata rows totaling 1,146,837,837 bytes. The backup was approximately four hours old when tested, so current production had ten additional content rows and 115 additional segment rows; visible-content, highlight, embedding, Auth, role, and Storage invariants matched.
- **Application proof:** created a synthetic local admin, ran the production smoke suite serially against the restored database, and received six passes: login page, missing-code rejection, public browse, representative public read, unauthenticated admin denial, and authenticated admin dashboard access. The optional detailed-health check was skipped because third-party production health dependencies were deliberately absent.
- **Storage accommodation:** recovered asset URLs correctly referenced the production Storage hostname while the isolated app trusted the local Storage hostname. After recording database invariants, URL fields were cleared only in the disposable copy for UI smoke. Underlying object recovery was proven separately by the exact independent-copy count, byte, and checksum verification above.
- **Cleanup:** deleted the synthetic admin, stopped the application, and destroyed the disposable Supabase stack without retaining its local database volume.
- **Initial failure and correction:** the first attempt used an older local CLI image whose Auth schema lacked a production column and whose `postgres` role could not truncate newer Storage vector tables. No restore was claimed. Repeating from empty with CLI `2.109.1` and the local `supabase_admin` role completed without errors.

#### 2026-07-17 recovery-point refresh

- **Database:** `~/.codex/backups/Lifebook/db003-production-20260717T085243Z` contains role, schema, and data dumps created read-only from production. The data dump contains 49 `COPY` sections. All SQL files and the manifest are mode `0600`, and `shasum -a 256 -c SHA256SUMS` passed.
- **Storage:** `~/Backups/Netflux/2026-07-17-db003-recovery/storage` contains 246 `audio` objects and 735 `media` objects. The 981-object, 1,146,837,837-byte inventory matches production exactly, and all entries in `storage.sha256` passed.
- **Scope:** this refresh did not run a second restore drill because the 2026-07-15 drill already proved the current restore procedure. It did not mutate production data, schema, migration history, bucket configuration, or Storage objects.
- **Launch gate recorded on 2026-07-17 (superseded by the 2026-08-25 policy):** manual recovery points are safeguards, not the required operating posture. Upgrade to an approved paid plan, enable the approved backup/PITR retention, automate database and Storage recovery points, and configure cost and capacity monitoring before marking DB-003 Verified.

#### 2026-07-25 recovery-point refresh

- **Database:** `~/.codex/backups/Lifebook/db003-production-20260725T042740Z` contains owner-only role, schema, and data dumps created read-only from production. The data dump contains 49 `COPY` sections. All three SQL files are mode `0600`, and `shasum -a 256 -c SHA256SUMS` passed.
- **Storage:** `~/Backups/Netflux/2026-07-25-db003-recovery/storage` contains 261 `audio` objects and 752 `media` objects. Production inventories captured before and after the copy matched the local 1,013-object, 1,222,139,218-byte inventory exactly, and all 1,013 entries in `storage.sha256` passed.
- **Scope:** this refresh did not run another restore drill because the 2026-07-15 drill already proved the current logical restore procedure. It did not mutate production data, schema, migration history, bucket configuration, Auth configuration, or Storage objects.
- **Launch gate recorded on 2026-07-25 (superseded by the 2026-08-25 policy):** this verified manual recovery point is current but does not establish the required recurring cadence. Automated database and Storage recovery points, freshness/failure alerts, approved retention, and a launch-stage plan decision remain required before marking DB-003 Verified.

#### 2026-08-25 Pro backup verification

- **Plan and project:** the linked organization is on Supabase Pro and production project `xmuqsgfxuaaophxnwure` is `ACTIVE_HEALTHY`.
- **Database backups:** a read-only `supabase backups list --project-ref xmuqsgfxuaaophxnwure` returned seven consecutive `COMPLETED` physical backups from 2026-08-18 through 2026-08-24. The latest completed at `2026-08-24T23:44:11.294Z` (2026-08-25 07:44 Singapore time). PITR is disabled by the approved early-stage cost/risk decision.
- **Scope:** no database, Storage, backup, or project configuration was changed. The July 2026 independent database and Storage copies remain historical recovery points; no recurring off-platform copy is currently approved.
- **Remaining proof:** restore one retained Pro backup into a safe temporary environment and record the database, Auth, Storage-metadata, and application smoke results. Configure proportionate capacity/cost alert delivery. Do not enable PITR solely to complete this record.

#### 2026-08-25 Pro capacity and cost baseline

This is the operating cadence adopted on that date, not evidence that every dashboard setting or alert has been verified. [DB-203](./DATABASE_PRODUCTION_READINESS.md#db-203-add-capacity-query-and-recovery-monitoring) owns the remaining acceptance items and threshold policy.

- **Cadence:** review the Supabase Usage and Upcoming Invoice pages monthly and after every database-facing production release. Review the daily backup inventory and database advisors after those releases. The organization billing-notification recipient must be monitored.
- **Thresholds:** use the [DB-203 signal/threshold/response table](./DATABASE_PRODUCTION_READINESS.md#pro-plan-baseline-2026-08-25), including disk, Storage, egress, backup freshness, and cost anomalies. Keep policy changes in that table rather than maintaining a second set of thresholds here.
- **Response:** investigate the largest tables, indexes, or files for capacity; pause unexpected uploads; investigate media delivery or abusive traffic for egress; and postpone destructive database work while backup availability is unresolved. Review Usage and the invoice before approving any paid add-on or Spend Cap change.
- **Limits of this baseline:** it uses Supabase quota notifications and human review. It does not claim custom threshold alerts, continuous external monitoring, or automated metric collection. Those require a later least-privilege credential decision. PITR remains deliberately disabled.
- **Pending dashboard verification:** confirm the Spend Cap state, billing-recipient monitoring, and billing-cycle end date in the authenticated Supabase dashboard before closing this part of DB-203.

### 5.4.2 Personal-library write admission (#23)

Released on 27 September 2026 in [PR #174](https://github.com/Jseow008/ThePlayBook/pull/174), `e8e93d70`. The migration and application are live; the [checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#finding-23-library-and-capture-admission--27-september-2026) records hosted and production verification.

- Library saves/progress: 120 attempts per account per minute, shared across devices;
  verified account identity selects the existing Redis limiter. Limiter failure returns
  503 without worker dispatch. Rate exhaustion returns 429 and Retry-After.
- The serialized durable client waits for Retry-After and sends the identical frozen
  mutation. At most three automatic retries; a sustained outage leaves the journal
  pending for existing Settings recovery. Logout, reset and unmount cancel waiting.
  Guest import retains all source records until their acknowledgement succeeds.
- Captures: the database admits 30 highlight/note row inserts/updates and 12 reflection
  row inserts/updates per account per 60-second window. Delete statements share the
  corresponding budget and consume one unit, allowing bulk deletion. Upserts count
  once. Windows begin with the first committed change; this is not a sliding-window
  or failed-attempt quota. Rolled-back transactions roll back their budget changes.
- Direct authenticated Data API calls receive the same DB admission as server routes.
  Existing ownership RLS and API burst checks remain. DB PT429 maps to HTTP 429;
  application routes add a conservative 60-second Retry-After.
- New/changed highlight text is bounded at 2,000 database characters and notes at 4,000;
  whitespace cannot evade the limit. Existing oversized legacy text can still be
  deleted or have unrelated fields changed. New highlights are capped at 50 per item,
  serialized with account admission; existing rows are not deleted to enforce a cap.
- `private.capture_write_budget` holds at most two rows per account, denies browser and
  service-role direct access, and cascades on Auth deletion. Trigger helpers are not
  browser-callable. Privileged service/maintenance writes retain their own controls.

Do not reset usage to bypass a refusal. Adjusting capture limits requires a reviewed
migration and updated concurrency fixtures. The remaining feedback, votes,
profile/preference, activity and legacy AI-usage controls are documented below.

### 5.4.3 Remaining account-write controls (#23)

Released in PR #176 (`a7cc3271`) on 27 September 2026. Production migration,
security/parity checks and authenticated application smoke passed; see the [checkpoint](PHASE_1_PERSONAL_RETRIEVAL.md#finding-23-remaining-write-boundaries--27-september-2026).
Feedback and notification preferences admit 20 committed writes/account/60 seconds;
onboarding admits 30. Windows start with the first committed write, upserts count once,
deletes consume one unit per statement, and transaction rollback rolls back admission.
Private counters have at most three rows/account and cascade on Auth deletion.
Feedback reason/details: 256/4,000 characters. Notification token: 256 characters.
Onboarding: at most 32 entries and 32 KiB serialized JSON, with constrained keys,
versions, statuses and timestamp strings. Existing limits in the onboarding RPC remain.
Reader settings use authenticated server admission (30 attempts/account/minute), strict
four-setting/ISO-time validation and a 2 KiB body bound; failures retain local settings.
Votes, activity and AI usage no longer accept browser table mutations. Existing server
route/AI admission and privileged maintenance controls remain their authoritative paths.

Authenticated activity logging admits 30/account/minute; history removal admits
20/account/minute shared across content IDs. Anonymous signed-visitor controls remain.

### 5.4.4 Interactive chat failure handling (#24)

Released through #178/#179 (`ca30f92f`) and verified live on 27 September 2026.

The library, Notes and Author Chat routes have a 50-second application deadline,
leaving response time inside the platform's 60-second limit. Cancellation reaches
retrieval/database/provider work. A preparation timeout returns `CHAT_TIMEOUT`/504;
client cancellation returns 499 when a response is still possible. Stream failures
use a safe UI error rather than a successful partial answer. Author Chat now uses
UI message streaming, matching the other clients. Already-open legacy Author clients
receive a refresh-required 409 before provider work, avoiding protocol misinterpretation.

Only a nonempty answer with an explicit successful finish is eligible for transcript
persistence, export and follow-up context. Interrupted responses keep the question
available for explicit retry. A retry is a new admitted attempt under existing rate,
quota and monetary controls; there is no automatic retry or assumed refund. Pending,
failed or changed evidence remains a retryable failure, distinct from a successful
search that finds no relevant evidence. Models and relevance thresholds are unchanged.
See [release evidence](PHASE_1_PERSONAL_RETRIEVAL.md#finding-24-graceful-chat-failures--27-september-2026)
for current verification/deployment status.
