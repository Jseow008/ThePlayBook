export function retryAfterMs(response: Response) {
    const value = response.headers?.get("Retry-After");
    if (!value) return undefined;
    if (/^\d+$/.test(value)) return Math.max(1000, Math.min(Number.MAX_SAFE_INTEGER, Number(value) * 1000));
    // Date.parse also accepts many invalid numeric delays as calendar years.
    if (!/^[a-z]{3},? /i.test(value)) return undefined;
    const delay = Date.parse(value) - Date.now();
    return Number.isFinite(delay) ? Math.max(1000, delay) : undefined;
}
