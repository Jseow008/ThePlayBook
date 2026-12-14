# Netflux audit, Phase 1

## Local checkpoint, 14 December 2026

Branch `codex/audit-phase1-release` in `netflux-phase1-432` contains implementation commit `df451882`. GitHub main and the ready deployment serving www.netflux.blog both matched `6af5ff73` from PR #432 at review time. Direct fetch was unavailable. The isolated checkout used local Git objects and GitHub commit data, verified against the exact commit SHA and tree. No application, database, hosted configuration or production changes were made.

## Changes

- S1 separates public verification, database checks and authenticated smoke tests. Manual dispatch requires protected main. Public preflight accepts only the canonical production origin and a validated public read or preview path. The two protected jobs have distinct credential sets. See [Operations](OPS.md#production-verification-checklist) for the environment setup and operator procedure.
- S2 pins 28 action references across six workflows. All ten checkouts disable credential persistence. Registry credentials are removed after Supabase setup. Dependabot checks Actions weekly. Workflow tests check permissions, triggers and secret placement in repository files. GitHub environment protections and provider-side credential scopes require separate verification.
- Q1 runs eight landing and Browse tests plus the Browse to Preview to Read journey on both desktop Chromium and mobile WebKit against the production build. The full development-server suite remains separate. The production admin network gate is unchanged.

## Evidence and remaining checks

- Type checking, lint and repository policy checks passed. Bash syntax checks passed for 64 workflow run steps. The security suite passed 263 tests and the capacity harness passed 34. All 60 focused tests passed, including cases shared with the security suite. Test setup was corrected for the repository's DOM environment and the Node CLI argument parser.
- The broader Vitest run recorded 3,004 passes, 326 skips and three failures. Local listener creation returned EPERM in two deployment health cases and one Supabase port recovery case. Three additional regression tests were added after that run and passed in the focused suite.
- The ordinary Turbopack build could not bind a worker port or fetch Google Fonts. An offline Webpack build with cached font files and synthetic CI settings passed along with Sharp trace and critical CSS checks. This fallback is local verification only.
- Playwright discovered 18 compiled cases and the separate sets of five public and two authenticated smoke tests. The compiled server failed to bind 127.0.0.1 on port 3100. Browser execution remains unverified. No live smoke dispatch or production credentials were used.

## Next action

Run the standard build, unit suite and both browser suites on a runner with loopback access, disposable seeded Supabase and access to the required fonts. Review the Chromium and WebKit results before release. Verify the protected environments and repository variable described in Operations before any live dispatch. Publication and hosted changes remain outside this local checkpoint.
