"use client";

import { AskAIIcon } from "@/components/ui/AskAIIcon";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ProtectedNavLink } from "@/components/ui/ProtectedNavLink";
import { UserNav } from "@/components/ui/UserNav";
import { Logo } from "@/components/ui/Logo";
import { cn } from "@/lib/utils";

export function MobileHeader({
    compact = false,
    readerSlotRef,
}: {
    compact?: boolean;
    readerSlotRef?: (element: HTMLDivElement | null) => void;
}) {
    const pathname = usePathname();
    const [isVisible, setIsVisible] = useState(true);
    const lastScrollYRef = useRef(0);
    const frameRef = useRef<number | null>(null);

    useEffect(() => {
        const handleScroll = () => {
            if (frameRef.current !== null) return;

            frameRef.current = window.requestAnimationFrame(() => {
                const currentScrollY = window.scrollY;
                const lastScrollY = lastScrollYRef.current;

                if (Math.abs(currentScrollY - lastScrollY) >= 10) {
                    setIsVisible(!(currentScrollY > lastScrollY && currentScrollY > 50));
                    lastScrollYRef.current = currentScrollY;
                }

                frameRef.current = null;
            });
        };

        window.addEventListener("scroll", handleScroll, { passive: true });

        return () => {
            window.removeEventListener("scroll", handleScroll);
            if (frameRef.current !== null) {
                window.cancelAnimationFrame(frameRef.current);
            }
        };
    }, []);

    useEffect(() => {
        setIsVisible(true);
        lastScrollYRef.current = window.scrollY;
        if (frameRef.current !== null) {
            window.cancelAnimationFrame(frameRef.current);
            frameRef.current = null;
        }
    }, [pathname]);

    return (
        <header
            data-testid="mobile-header"
            onFocusCapture={() => setIsVisible(true)}
            style={{ transform: isVisible ? "translateY(0)" : "translateY(-100%)" }}
            className={cn(
                "mobile-header-motion lg:hidden fixed top-0 left-0 right-0 z-40 bg-background/95 backdrop-blur-md border-b app-divider flex items-center justify-between px-4 transition-transform duration-300 motion-reduce:transition-none",
                compact ? "mobile-header-compact-height" : "mobile-header-height"
            )}
        >
            <Link prefetch={false} href="/browse" aria-label="Browse Netflux" className="touch-target-44 inline-flex items-center">
                <Logo height={compact ? 24 : 28} priority />
            </Link>
            <div className={cn("flex items-center", readerSlotRef ? "gap-1.5" : "gap-3")}>
                {readerSlotRef && <div className="flex items-center gap-1 empty:hidden" ref={readerSlotRef} />}
                <ProtectedNavLink prefetch={false}
                    href="/ask"
                    aria-label="Ask AI"
                    title="Ask AI"
                    aria-current={pathname === "/ask" ? "page" : undefined}
                    className="app-focus group inline-flex min-h-11 shrink-0 items-center rounded-full"
                >
                    <span className={cn(
                        "inline-flex h-8 items-center justify-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors",
                        pathname === "/ask" ? "app-choice" : "border-border bg-primary/10 text-primary group-hover:bg-primary/15"
                    )}>
                        <AskAIIcon className="size-4" aria-hidden="true" />
                        Ask AI
                    </span>
                </ProtectedNavLink>
                <UserNav />
            </div>
        </header>
    );
}
