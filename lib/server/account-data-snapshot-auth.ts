import "server-only";

import { createClient } from "@/lib/supabase/server";

export type VerifiedAccountDataSession = {
    accountId: string;
    sessionId: string;
};

/**
 * Verifies both the current account and the Supabase Auth session that owns
 * a resumable export. `getUser` catches deleted or revoked users; `getClaims`
 * verifies the access-token claims rather than trusting cookie contents.
 */
export async function getVerifiedAccountDataSession(): Promise<VerifiedAccountDataSession | null> {
    const supabase = await createClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return null;

    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (
        error
        || !claims
        || claims.sub !== user.id
        || typeof claims.session_id !== "string"
    ) {
        return null;
    }

    return { accountId: user.id, sessionId: claims.session_id };
}

// The confirmation belongs to a particular login, even when the same
// account signs back in. The headers express intent, never authorization.
export async function matchesAccountConfirmation(
    request: Request,
    supabase: Awaited<ReturnType<typeof createClient>>,
    verifiedUserId: string,
) {
    const sessionId = request.headers.get("x-netflux-session");
    if (!sessionId || request.headers.get("x-netflux-account") !== verifiedUserId) return false;
    const { data, error } = await supabase.auth.getClaims();
    return !error && data?.claims?.sub === verifiedUserId && data.claims.session_id === sessionId;
}
