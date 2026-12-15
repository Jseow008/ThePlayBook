# Manual Admin upload limit (M1)

The Admin editor accepts manual cover, hero and audio files up to **4 MB (4,000,000 bytes)**, inclusive. Each picker and drop zone states the limit and rejects larger files without uploading or replacing a URL. Pasted URLs, generated narration, existing media/playback, allowed file types and Storage destinations are unchanged. The two existing multipart API routes independently enforce the same per-file cap and allow 4,100,000 bytes for the entire multipart body, measured as it is read. They retain the existing rate limits and admin check before reading the body.

This change only addresses manual upload size and error handling. File types still use the existing MIME and extension checks. The app does not decode or quarantine media. Supporting larger files requires a separate upload design. No new bucket, storage policy, migration, secret or deployment setting is needed.

## Verification

Branch `codex/m1-manual-upload-440` in `netflux-m1-440` starts at `c8b0058a` (#440). The 36 focused tests in `tests/api/admin-manual-upload.test.ts` and `tests/components/ContentForm.test.tsx` passed with Node 22.23.1, along with lint, repository policy checks and type checking. The route tests exercise actual multipart bytes against mocked Storage. They cover the inclusive limit, rejection one byte over, missing and understated Content-Length, rate limits, authentication and preservation of prior URLs. GitHub CI checks the release build.

For an end-to-end check in a disposable environment, try each picker and drop zone with valid media at 4,000,000 bytes and one byte above. Only the former should send a request. Verify that an oversize direct API request returns 413 without a Storage write and that replacing rejected media with a valid file still works. Never use production objects as test fixtures.

To roll back the limit, revert the editor and both handlers together. Existing assets and URLs need no data migration.
