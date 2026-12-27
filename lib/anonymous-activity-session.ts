const ID = "netflux_reader_visitor_id";
const TOKEN = "netflux_reader_visitor_token";
const EXPIRY = "netflux_reader_visitor_token_expires_at";
const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Session = { visitorId: string; visitorToken: string; expiresAt: number };
let issuing: Promise<Session | Response> | undefined;

// Only the server verifies signatures. Check the envelope to reject torn storage
// writes, expired sessions and tokens that belong to another visitor.
function session(id: unknown, token: unknown, expiry: unknown): Session | undefined {
    if (typeof id !== "string" || !VISITOR_ID.test(id) || typeof token !== "string"
        || typeof expiry !== "number" || !Number.isSafeInteger(expiry) || expiry <= Date.now() + 60_000) return;
    const prefix = `v1.${id}.${expiry}.`;
    const signed = token.startsWith(prefix) && /^[A-Za-z0-9_-]{43}$/.test(token.slice(prefix.length));
    if (!signed && !(process.env.NODE_ENV === "development" && token === "")) return;
    return { visitorId: id, visitorToken: token, expiresAt: expiry };
}

async function issue() {
    const response = await fetch("/api/activity/anonymous-session", { method: "POST", keepalive: true });
    if (!response.ok) return response;
    const data = await response.json();
    const fresh = session(data?.visitor_id, data?.visitor_token, data?.expires_at);
    if (!fresh) throw new Error("Invalid activity session response");
    try {
        localStorage.setItem(ID, fresh.visitorId);
        localStorage.setItem(TOKEN, fresh.visitorToken);
        localStorage.setItem(EXPIRY, String(fresh.expiresAt));
    } catch { /* Storage may be unavailable. This response is still usable. */ }
    return fresh;
}

export function getAnonymousActivitySession() {
    try {
        const cached = session(localStorage.getItem(ID), localStorage.getItem(TOKEN), Number(localStorage.getItem(EXPIRY)));
        if (cached) return cached;
    } catch { /* Use the session endpoint even if storage is blocked. */ }
    issuing ??= issue().finally(() => { issuing = undefined; });
    return issuing;
}

export function forgetRejectedSession(token: string) {
    try {
        if (localStorage.getItem(TOKEN) === token) localStorage.removeItem(TOKEN);
    } catch { /* No persistent cache to invalidate. */ }
}
