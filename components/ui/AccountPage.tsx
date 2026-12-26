"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuthUser } from "@/hooks/useAuthUser";

// The server payload can outlive the session that requested it in the router cache.
export function AccountPage({ ownerId, children }: { ownerId: string; children: ReactNode }) {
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

    return currentId === ownerId ? children : <div className="min-h-screen" aria-busy="true" />;
}
