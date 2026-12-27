"use client";

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { getBrowserUser, resetBrowserUserLookup } from "@/lib/supabase/browser-user";
import { resolveAuthUserResult } from "@/lib/supabase/auth-errors";
import { clearAllNotesChatSessions } from "@/lib/notes-chat-session";
import { clearLibraryChatSessions } from "@/lib/library-chat-session";

import { clearInsightDrafts } from "@/lib/insight-note-draft";
import { clearNoteDrafts } from "@/lib/note-draft";

function clearReflectionDrafts(previousId?: string | null) {
    try {
        const storage = window.sessionStorage;
        for (let index = storage.length - 1; index >= 0; index--) {
            const key = storage.key(index);
            if (key && (key.startsWith("netflux_reflection_draft:v1:")
                || (previousId && key.startsWith(`netflux_reflection_draft:v2:user:${previousId}:`)))) {
                storage.removeItem(key);
            }
        }
        if (previousId) storage.removeItem("netflux_reflection_handoff");
    } catch {
        // Storage can be unavailable in private browsing.
    }
}

const AUTH_CONTEXT_MISSING = Symbol("AUTH_CONTEXT_MISSING");
const AuthUserContext = createContext<User | null | undefined | typeof AUTH_CONTEXT_MISSING>(AUTH_CONTEXT_MISSING);
const AuthSessionEpochContext = createContext<number>(0);

export function AuthUserProvider({
    children,
    initialUser,
}: {
    children: ReactNode;
    initialUser?: User | null | undefined;
}) {
    const [user, setUser] = useState<User | null | undefined>(initialUser);
    const [hasHydrated, setHasHydrated] = useState(false);
    const [sessionEpoch, setSessionEpoch] = useState(0);

    useEffect(() => {
        setUser(initialUser);
    }, [initialUser]);

    useEffect(() => {
        const supabase = createClient();
        let isMounted = true;
        let bootstrapSuperseded = false;
        let previousId = initialUser?.id;
        clearReflectionDrafts();

        if (initialUser === undefined) {
            getBrowserUser().then((result) => {
                if (!isMounted || bootstrapSuperseded) return;
                const { user, error } = resolveAuthUserResult(result);
                if (error) {
                    setUser((current) => current === undefined ? null : current);
                    return;
                }
                previousId = user?.id;
                setUser(user);
            }).catch(() => {
                if (!isMounted || bootstrapSuperseded) return;
                setUser((current) => current === undefined ? null : current);
            });
        }

        setHasHydrated(true);

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (!isMounted) return;
            // A lookup started before an auth change cannot replace the newer
            // session, including a completed sign-out. INITIAL_SESSION still
            // allows the bootstrap lookup to validate the stored identity.
            if (_event !== "INITIAL_SESSION") bootstrapSuperseded = true;
            if (_event !== "INITIAL_SESSION") resetBrowserUserLookup();
            // This provider stays mounted when Notes is closed, including on Settings.
            if (_event === "SIGNED_OUT") { clearAllNotesChatSessions(); clearLibraryChatSessions(); clearNoteDrafts(); }
            if (_event === "SIGNED_OUT" || (previousId && previousId !== session?.user.id)) clearInsightDrafts();
            if (previousId && previousId !== session?.user.id) clearReflectionDrafts(previousId);
            previousId = session?.user.id;
            setUser(session?.user ?? null);
            // A token refresh keeps the same authenticated session. A sign-in,
            // sign-out, or replacement session gets a new cache generation.
            if (_event !== "TOKEN_REFRESHED") {
                setSessionEpoch((current) => current + 1);
            }
        });

        return () => {
            isMounted = false;
            subscription.unsubscribe();
        };
    }, [initialUser]);

    const contextUser = hasHydrated ? user : initialUser;

    return createElement(
        AuthUserContext.Provider,
        { value: contextUser },
        createElement(AuthSessionEpochContext.Provider, { value: sessionEpoch }, children),
    );
}

export function useAuthUser() {
    const user = useContext(AuthUserContext);

    if (user === AUTH_CONTEXT_MISSING) {
        throw new Error("useAuthUser must be used within an AuthUserProvider");
    }

    return user;
}

export function useAuthSessionIdentity() {
    return {
        user: useAuthUser(),
        sessionEpoch: useContext(AuthSessionEpochContext),
    };
}
