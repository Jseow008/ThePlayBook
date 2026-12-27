import "server-only";

import { getRequestId } from "@/lib/server/api";
import { createLibraryRouteTiming } from "@/lib/server/library-route-timing";

// Postgres detail and message fields may include the failing row.
export function highlightFailure(error: unknown) {
    const code = (error as { code?: unknown } | null)?.code;
    return { code: typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : "UNKNOWN" };
}

export type HighlightWriteTiming = ReturnType<typeof createLibraryRouteTiming>;
type Save = (requestId: string, timing: HighlightWriteTiming) => Promise<Response>;

// Only server-generated correlation IDs, numeric timings and HTTP status leave
// this boundary. Never include payloads, exception details or resource URLs.
export async function observeHighlightWrite(method: "POST" | "PATCH", save: Save) {
    const started = performance.now();
    const requestId = getRequestId();
    const timing = createLibraryRouteTiming();
    let status = 500;
    try {
        const response = await save(requestId, timing);
        status = response.status;
        response.headers.set("Cache-Control", "no-store");
        response.headers.set("X-Request-Id", requestId);
        response.headers.set("Server-Timing", timing.header());
        return response;
    } finally {
        const elapsed = Math.round(performance.now() - started);
        if (elapsed >= 1000 || status >= 400) {
            console.info("highlight_write", { method, status, request_id: requestId, duration_ms: elapsed, phases: timing.header() });
        }
    }
}
