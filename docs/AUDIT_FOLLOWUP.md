# N3 · Public catalogue search

The search page and API validate search parameters before issuing the catalogue RPC. Query searches share a limit of 60 searches per minute per trusted network address, including all filters and both entry points. Readers sharing one network share its allowance. The ordinary no-query page listing remains separate. The API rejects duplicate values, accepts video searches and returns a retry interval for a quota denial or unavailable limiter. Missing trusted identity on hosted requests stops the query.

The four-second application timer covers category resolution and the search RPC after admission. Limiter latency is separate. The timer stops waiting for shared category results but does not cancel a shared cache fill. The database migration adds a three-second statement timeout only to the existing search function, preserving ranking, grants and pagination. PostgreSQL clients that call the function directly need their own statement budget. The PostgREST runtime must apply the function setting before starting the query.

## Verification and release

Branch `codex/n3-catalog-440` in `netflux-n3-440` starts at `c8b0058a` (#440). The focused Node 22 suite passed 135 tests including cancellation, video filtering and shared admission. Nine database cases were skipped locally because the sandbox could not access Docker. The catalogue CI job uses disposable Supabase. It checks the function configuration and, only on the loopback CI stack, holds a temporary lock to verify PostgreSQL cancellation before the client deadline. Each benchmark case uses its own synthetic network address for all 31 requests.

[Initial N3 catalogue CI](https://github.com/Jseow008/ThePlayBook/actions/runs/49574906904/job/152650179305) at `012e4bdb` passed all nine database tests. The blocked query test took 3,036 ms. The independent [M1 upload correction](https://github.com/Jseow008/ThePlayBook/pull/441) merged into main at `f33c1b1b`. Integrating it into N3 produced no file conflicts. All 171 combined focused cases, lint and type checking passed locally. The nine database cases require the disposable stack. Verify CI again on the combined revision.

Keep release on hold until all of the following are complete.

1. Check CI evidence for pagination, ranking, cancellation and latency. Verify the shared quota and retry behavior with normal and shared-network traffic.
2. Follow the [disposable hosted verification procedure](OPS.md#22-disposable-hosted-database-verification) and attach the results to the PR. Confirm hosted PostgREST honors the statement setting, the limiter is available, and normal book, video, topic and passage searches work from both entry points. Do not lock a shared database for testing.
3. Review the production change list under [OPS §2.2](OPS.md#22-disposable-hosted-database-verification). Apply only authorized, pending migrations. Verify migration parity before promoting the application.

For an [authorized rollback](../AGENTS.md#standing-authorization), restore the preceding app revision. Follow OPS §2.2 to restore the prior statement timeout on the exact signature in the migration, resetting that function setting if it was absent. Reload the PostgREST schema cache. Leave role defaults and other function settings unchanged.
