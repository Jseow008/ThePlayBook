import type { QueryClient } from "@tanstack/react-query";
import { retryAfterMs } from "@/lib/retry-after";

export class HighlightWaitError extends Error {
    constructor(readonly retryAt: number) {
        super(`Please wait ${Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))} seconds before trying again.`);
    }
}

export function checkHighlightLimit(response: Response) {
    if (response.status === 429 || (response.status === 503 && response.headers?.has("Retry-After"))) {
        throw new HighlightWaitError(Date.now() + (retryAfterMs(response) ?? 60_000));
    }
}

// Shared across editors in one tab. Keys contain only scope and target IDs,
// never note text. Old sessions cannot hold the next account's writes.
const registries = new WeakMap<QueryClient, { active: Set<string>; deadlines: Map<string, number> }>();
export function beginHighlightWrite(client: QueryClient, bucket: string, target: string) {
    const registry = registries.get(client) ?? { active: new Set<string>(), deadlines: new Map<string, number>() };
    registries.set(client, registry);
    for (const [key, deadline] of registry.deadlines) {
        if (deadline <= Date.now()) registry.deadlines.delete(key);
    }
    const retryAt = registry.deadlines.get(bucket);
    if (retryAt) throw new HighlightWaitError(retryAt);
    const key = bucket + ":" + target;
    if (registry.active.has(key)) throw new Error("A save is already in progress.");
    registry.active.add(key);
    return (error: unknown) => {
        registry.active.delete(key);
        if (error instanceof HighlightWaitError) {
            registry.deadlines.set(bucket, Math.max(registry.deadlines.get(bucket) ?? 0, error.retryAt));
        }
    };
}
