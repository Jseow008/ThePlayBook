# Netflux Agent Guide

## Execution Efficiency and Continuity

Prioritize effective progress and wall-clock efficiency while preserving required security, authorization, testing, and release gates. Read [run efficiency](docs/RUN_EFFICIENCY.md) before substantial implementation, delegation, or evaluation work; apply its delegation and evidence rules. Broad authorization permits action but does not require more agents or repeated verification.

- After 20–30 minutes without resolving a blocker, report what is known and choose a concrete next step. This is a decision checkpoint, not a reason to abandon useful work.
- Test a small, separate development sample before a full benchmark. Never tune against held-out results or rerun until a favorable result appears.
- After two unsuccessful attempts at the same approach, reassess the design before another experiment.
- Reuse evidence only when its relevant inputs and implementation are unchanged. Rerun affected checks or unresolved failures; old model responses cannot validate changed prompts or models.
- Raise product tradeoffs and scope changes early, with options, a recommendation, and user-visible consequences. Continue independent authorized work while necessary decisions are pending.
- Before handoff, pause, or context limits, update the task's existing tracked status document with branch/worktree, commit, completed evidence, failed attempts, blockers, pending decisions, and exact next action. Never include secrets. On resumption, read the checkpoint and verify current state instead of restarting.

## UI and Design

Use the current product, [design guide](docs/DESIGN.md), and [CSS tokens](app/globals.css) as the source of truth. Read the guide and relevant components before proposing UI changes.

Preserve layout and section order, fonts and typography scale, spacing and breakpoints, and product identity. Preserve copy hierarchy unless the user requests copy changes. Redesigns—including new design systems, typography swaps, section reshuffling, or CTA strategy changes—require explicit user approval.

Use `ui-ux-pro-max` only for narrow reference and polish: backgrounds, borders/shadows/gradients, interaction states, motion, accessibility, and consistency. Use `--domain ux`, `web`, `style`, or `react`; never apply generated design systems as project authority. Use `--design-system` only for an explicitly requested redesign exploration.

Before editing, state what remains unchanged. Keep edits localized and reversible, and validate desktop and mobile behavior.

Landing-page work defaults to polish in `components/ui/LandingPage.tsx`, `app/globals.css`, and `components/ui/AmbientBackground.tsx`. Adding or moving sections, rewriting the landing page, or replacing the hero requires an explicit request.

## Standing authorization

The owner authorizes the following work for Netflux within the requested scope. Carry existing decisions forward across retries and sessions. Respect any narrower instruction, including local-only work or a deployment hold.

- Investigate failures, fix them, run verification, and create or update PRs. Merge after the required checks and scope review pass.
- Deploy application or database changes when the owner explicitly requests that release. If merging automatically promotes those changes, verify the request before enabling the merge. The release request also covers its reviewed, non-destructive migrations once disposable testing and [OPS §2.2](docs/OPS.md#22-disposable-hosted-database-verification) pass. Do not ask for a second approval of the same release or migration list.
- Use an equivalent tool or environment when the usual one is unavailable. Verify the same properties on the same candidate and target, and record the substitution and results. A missing or failed check stays open until resolved.
- Verify each requested deployment, investigate regressions, and make safe, reversible fixes through the same checks. Recheck affected behavior and report the outcome.

**Ask before** destructive operations on persistent data, security-sensitive exceptions, work outside the authorized scope, or additional spending outside Codex API usage.

Check pricing before provisioning a hosted database or branch, retrieving or restoring a backup, calling a metered provider or upgrading a plan. If there is an additional charge or the price is uncertain, pause that action. Give the owner the estimate or explain what is unknown, the billing period and any free option. Free backup inventory checks and resources already included at no extra cost may proceed. Prefer a no-cost equivalent when available.

Ask once per unresolved decision. Reuse the answer within its scope and spending limit. Continue independent work while waiting. Never bypass required reviews, access controls or CI.

## Pull Requests and Production

`main` is protected: publish through pull requests, never push directly to it.

1. Start each independent change from freshly fetched `origin/main`, using a `codex/<task>` branch, not an existing feature branch. Intentionally stacked PRs must have the `stacked-pr` label and name their parent PR.
2. Use separate Codex-managed worktrees for parallel tasks when practical; isolation does not replace scope checks.
3. Commit only intended files. Before opening a PR and again before enabling auto-merge, inspect `git log --oneline origin/main..HEAD` and `git diff --name-status origin/main...HEAD`.
4. Push and open a ready-for-review PR. Verify its GitHub file list with `gh pr diff <number> --name-only`; use `git diff --stat origin/main...HEAD` for local summary statistics.
5. Apply the [P1 and live AI release checks](docs/OPS.md#p1-library-sync-and-notes-release-checks) before enabling auto-merge. Run all three signed-in journeys for affected Library, sync or Notes changes. Changes to provider integrations, retrieval logic, indexing, prompts or model configuration require live verification of each affected path, even outside Notes. Record the scope, test mode and results in the PR. Track deferred live checks through the final consolidated review.
6. After `PR scope` passes, scope inspection is clean and any production prerequisites are met, enable squash auto-merge with `gh pr merge <number> --auto --squash`. Required `validate` and `Security Validation` checks must pass on the final candidate. If auto-merge is unavailable, verify the same checks and squash the reviewed head through GitHub.
7. For production releases, verify the deployed commit and affected workflows using the [production checklist](docs/OPS.md#production-verification-checklist). For other merges, follow up on failed checks.

For database-facing changes, link the [release evidence](docs/OPS.md#22-disposable-hosted-database-verification) in the PR before promotion. Record migrations already applied and never replay them. Approval of a release does not waive its checks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
