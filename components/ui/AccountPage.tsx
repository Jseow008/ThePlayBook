"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuthUser } from "@/hooks/useAuthUser";

const subscribe = () => () => {};
const clientRender = () => false;
const serverRender = () => true;

// The server payload can outlive the session that requested it in the router cache.
export function AccountPage({ ownerId, children, prerender = false }: {
    ownerId: string;
    children: ReactNode;
    prerender?: boolean;
}) {
    const serverPass = useSyncExternalStore(subscribe, clientRender, serverRender);
    const user = useAuthUser();
    const router = useRouter();
    const requested = useRef<string | null>(null);
    const currentId = user === undefined ? undefined : user?.id ?? null;
    useEffect(() => {
        if (currentId === undefined || currentId === ownerId) {
            requested.current = null;
            return;
        }
        const target = `${ownerId}:${currentId}`;
        if (requested.current === target) return;
        requested.current = target;
        router.refresh();
    }, [currentId, ownerId, router]);

    // Only the authenticated server response and its matching first hydration
    // pass may render pending Notes. Cached client navigations stay empty.
    if (prerender && serverPass && (currentId === undefined || currentId === ownerId)) {
        return <div hidden inert>{children}</div>;
    }

    return currentId === ownerId ? children : <div className="min-h-screen" aria-busy="true" />;
}
