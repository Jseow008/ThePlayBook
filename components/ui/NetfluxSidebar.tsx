"use client";

import { AskAIIcon } from "@/components/ui/AskAIIcon";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ProtectedNavLink } from "@/components/ui/ProtectedNavLink";
import { usePathname, useSearchParams } from "next/navigation";
import {
    BookmarkSimpleIcon,
    BooksIcon,
    BookOpenTextIcon,
    CheckCircleIcon,
    CrosshairIcon,
    HouseIcon,
    MagnifyingGlassIcon,
    NotebookIcon,
} from "@phosphor-icons/react";
import {
    ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { Logo } from "@/components/ui/Logo";
import { AVATAR_ICONS } from "@/lib/avatars";
import { useAuthUser } from "@/hooks/useAuthUser";
import { SignInLink } from "@/components/ui/SignInLink";

const navItems = [
    { icon: MagnifyingGlassIcon, label: "Search", href: "/search" },
    { icon: HouseIcon, label: "Browse", href: "/browse" },
    { icon: CrosshairIcon, label: "Focus", href: "/focus" },
];

const activeRouteClass = "text-foreground bg-selection-surface border-l-4 app-route-marker hover:bg-selection-surface";
const notesItem = { icon: NotebookIcon, label: "Notes", href: "/notes" };

export function NetfluxSidebar() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [isExpanded, setIsExpanded] = useState(false);
    const [isLibraryOpen, setIsLibraryOpen] = useState(false);
    const [isAskOpen, setIsAskOpen] = useState(false);
    const sidebarRef = useRef<HTMLElement | null>(null);
    const libraryWasOpenOnPressRef = useRef(false);
    const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const isPointerInsideRef = useRef(false);
    const user = useAuthUser();
    const [hasMounted, setHasMounted] = useState(false);

    const clearHoverTimeout = () => {
        if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
            hoverTimeoutRef.current = null;
        }
    };

    const handleMouseEnter = () => {
        clearHoverTimeout();
        // Touch browsers can leave a synthetic mouse parked over the collapsed rail.
        if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;
        isPointerInsideRef.current = true;
        hoverTimeoutRef.current = setTimeout(() => {
            setIsExpanded(true);
        }, 300); // 300ms delay
    };

    const handleMouseLeave = () => {
        isPointerInsideRef.current = false;
        clearHoverTimeout();
        if (sidebarRef.current?.contains(document.activeElement)) {
            return;
        }
        setIsExpanded(false);
    };

    const handleFocusCapture = () => {
        clearHoverTimeout();
        setIsExpanded(true);
    };

    const handleBlurCapture = (event: React.FocusEvent<HTMLElement>) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
            return;
        }
        if (isPointerInsideRef.current) {
            return;
        }
        setIsExpanded(false);
    };

    const { inProgressCount, completedCount, myListCount, totalLibraryItems, isLoaded } = useReadingProgress();
    const avatarSrc =
        user?.user_metadata?.avatar_icon
            ? (AVATAR_ICONS.find(i => i.id === user.user_metadata.avatar_icon)?.src || AVATAR_ICONS[0].src)
            : user?.user_metadata?.avatar_url;

    useEffect(() => {
        setHasMounted(true);
    }, []);

    // Close accordion sections when the sidebar collapses.
    useEffect(() => {
        if (!isExpanded) {
            setIsLibraryOpen(false);
            setIsAskOpen(false);
        }
    }, [isExpanded]);

    const showLibraryBadge = hasMounted && isLoaded && totalLibraryItems > 0;
    const isLibrarySectionActive = pathname.startsWith("/library");
    const isFullPageNotesAskActive = pathname === "/ask" && searchParams.get("scope") === "notes";
    const isInlineNotesAskActive = pathname === notesItem.href && searchParams.get("ask") === "1";
    const isAskTheseNotesActive = isInlineNotesAskActive || isFullPageNotesAskActive;
    const isAskMyLibraryActive = pathname === "/ask" && !isFullPageNotesAskActive;
    const isNotesSectionActive = pathname === notesItem.href && !isInlineNotesAskActive;
    const isAskSectionActive = isAskMyLibraryActive || isAskTheseNotesActive;
    const isAuthLoading = !hasMounted || user === undefined;

    // Keep the current section expanded when it owns the active route.
    useEffect(() => {
        if (isExpanded && isLibrarySectionActive) {
            setIsLibraryOpen(true);
        }
    }, [isExpanded, isLibrarySectionActive]);

    useEffect(() => {
        if (isExpanded && isAskSectionActive) {
            setIsAskOpen(true);
        }
    }, [isAskSectionActive, isExpanded]);

    return (
        <aside
            ref={sidebarRef}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
            className={cn(
                "fixed left-0 top-0 bottom-0 z-50 bg-background/95 backdrop-blur-md border-r app-divider transition-all duration-300 hidden lg:flex flex-col",
                isExpanded ? "w-56" : "w-16"
            )}
        >
            <Link prefetch={false}
                href="/browse"
                aria-label="Browse Netflux"
                className="flex h-16 shrink-0 items-center overflow-hidden border-b app-divider app-focus-inset px-3.5"
            >
                <Logo variant={isExpanded ? "wordmark" : "symbol"} height={32} priority />
            </Link>

            {/* Navigation */}
            <nav className="flex-1 py-6 overflow-y-auto">
                <ul className="space-y-1">
                    {navItems.map((item) => {
                        const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                        return (
                            <li key={item.href}>
                                <Link prefetch={false}
                                    href={item.href}
                                    title={!isExpanded ? item.label : undefined}
                                    aria-current={isActive ? "page" : undefined}
                                    className={cn(
                                        "flex items-center h-12 px-4 app-focus-inset transition-colors",
                                        isExpanded ? "justify-start gap-3" : "justify-center",
                                        isActive
                                            ? activeRouteClass
                                            : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                    )}
                                >
                                    <item.icon
                                        className={cn(
                                            "size-5 flex-shrink-0",
                                            isActive && "text-selection-ink"
                                        )}
                                        weight="duotone"
                                    />
                                    <span
                                        className={cn(
                                            "text-sm font-medium transition-opacity whitespace-nowrap",
                                            isExpanded ? "opacity-100" : "opacity-0 w-0"
                                        )}
                                    >
                                        {item.label}
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>

                {/* Divider */}
                <div className="my-4 mx-4 border-t app-divider" />

                {/* Library Section */}
                <div className="space-y-1">
                    <button
                        type="button"
                        title={!isExpanded ? "Library" : undefined}
                        aria-label={!isExpanded && showLibraryBadge
                            ? `Library, ${totalLibraryItems} ${totalLibraryItems === 1 ? "item" : "items"}`
                            : "Library"}
                        aria-expanded={isExpanded && isLibraryOpen}
                        aria-controls="sidebar-library-subnav"
                        onPointerDown={() => {
                            libraryWasOpenOnPressRef.current = isExpanded && isLibraryOpen;
                        }}
                        onClick={(event) => {
                            // Focus can auto-open the active Library section during a pointer press.
                            const wasOpen = event.detail > 0
                                ? libraryWasOpenOnPressRef.current
                                : isExpanded && isLibraryOpen;
                            setIsExpanded(true);
                            setIsLibraryOpen(!wasOpen);
                        }}
                        className={cn(
                            "w-full flex items-center h-12 px-4 app-focus-inset transition-colors text-muted-foreground hover:text-foreground hover:bg-accent/50",
                            isExpanded ? "justify-start gap-3" : "justify-center",
                            isLibrarySectionActive && activeRouteClass
                        )}
                    >
                        <div className="pointer-events-none relative flex-shrink-0">
                            <BooksIcon className={cn("size-5", isLibrarySectionActive && "text-selection-ink")} weight="duotone" />
                            {!isExpanded && showLibraryBadge && (
                                <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 flex items-center justify-center bg-primary text-primary-foreground text-[10px] font-bold rounded-full px-1">
                                    {totalLibraryItems > 9 ? "9+" : totalLibraryItems}
                                </span>
                            )}
                        </div>
                        {isExpanded && (
                            <>
                                <span className="text-sm font-medium transition-opacity whitespace-nowrap flex-1 text-left opacity-100">
                                    Library
                                </span>
                                <ChevronDown
                                    className={cn(
                                        "size-4 transition-transform",
                                        isLibraryOpen && "rotate-180"
                                    )}
                                />
                            </>
                        )}
                    </button>

                    {/* Library Sub-items (only when expanded and open) */}
                    {isExpanded && isLibraryOpen && (
                        <div id="sidebar-library-subnav" className="ml-4 space-y-1">
                            {/* Saved */}
                            <Link prefetch={false}
                                href="/library/my-list"
                                aria-current={pathname === "/library/my-list" ? "page" : undefined}
                                className={cn(
                                    "flex items-center h-10 px-4 app-focus-inset transition-colors rounded-md",
                                    pathname === "/library/my-list"
                                        ? "text-selection-ink bg-selection-surface"
                                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                )}
                            >
                                <BookmarkSimpleIcon className="size-4 mr-3 flex-shrink-0" weight="duotone" />
                                <span className="text-sm whitespace-nowrap flex-1">Saved</span>
                                {myListCount > 0 && (
                                    <span className="text-xs bg-secondary text-secondary-foreground px-1.5 py-0.5 rounded-full font-medium">
                                        {myListCount}
                                    </span>
                                )}
                            </Link>

                            {/* Continue Reading */}
                            <Link prefetch={false}
                                href="/library/reading"
                                aria-current={pathname === "/library/reading" ? "page" : undefined}
                                className={cn(
                                    "flex items-center h-10 px-4 app-focus-inset transition-colors rounded-md",
                                    pathname === "/library/reading"
                                        ? "text-selection-ink bg-selection-surface"
                                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                )}
                            >
                                <BookOpenTextIcon className="size-4 mr-3 flex-shrink-0" weight="duotone" />
                                <span className="text-sm whitespace-nowrap flex-1">Continue Reading</span>
                                {inProgressCount > 0 && (
                                    <span className="text-xs bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded-full font-medium">
                                        {inProgressCount}
                                    </span>
                                )}
                            </Link>

                            {/* Completed */}
                            <Link prefetch={false}
                                href="/library/completed"
                                aria-current={pathname === "/library/completed" ? "page" : undefined}
                                className={cn(
                                    "flex items-center h-10 px-4 app-focus-inset transition-colors rounded-md",
                                    pathname === "/library/completed"
                                        ? "text-selection-ink bg-selection-surface"
                                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                )}
                            >
                                <CheckCircleIcon className="size-4 mr-3 flex-shrink-0" weight="duotone" />
                                <span className="text-sm whitespace-nowrap flex-1">Completed</span>
                                {completedCount > 0 && (
                                    <span className="text-xs bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full font-medium">
                                        {completedCount}
                                    </span>
                                )}
                            </Link>
                        </div>
                    )}
                </div>

                <div className="space-y-1 pt-2">
                    <ProtectedNavLink prefetch={false}
                        href={notesItem.href}
                        title={!isExpanded ? notesItem.label : undefined}
                        aria-current={isNotesSectionActive ? "page" : undefined}
                        className={cn(
                            "flex items-center h-12 px-4 app-focus-inset transition-colors text-muted-foreground hover:text-foreground hover:bg-accent/50",
                            isExpanded ? "justify-start gap-3" : "justify-center",
                            isNotesSectionActive && activeRouteClass
                        )}
                    >
                        <notesItem.icon
                            className={cn(
                                "size-5 flex-shrink-0",
                                isNotesSectionActive && "text-selection-ink"
                            )}
                            weight="duotone"
                        />
                        <span
                            className={cn(
                                "text-sm font-medium transition-opacity whitespace-nowrap",
                                isExpanded ? "opacity-100" : "opacity-0 w-0"
                            )}
                        >
                            {notesItem.label}
                        </span>
                    </ProtectedNavLink>
                </div>

                <div className="mt-4 mx-4 border-t app-divider" />

                <div className="space-y-1 pt-4">
                    {isExpanded ? (
                        <button
                            aria-expanded={isAskOpen}
                            onClick={() => setIsAskOpen(!isAskOpen)}
                            className={cn(
                                "w-full flex items-center h-12 px-4 app-focus-inset transition-colors text-muted-foreground hover:text-foreground hover:bg-accent/50 justify-start gap-3",
                                isAskSectionActive && activeRouteClass
                            )}
                        >
                            <AskAIIcon className={cn("size-5 flex-shrink-0", isAskSectionActive && "text-selection-ink")} />
                            <span className="text-sm font-medium whitespace-nowrap flex-1 text-left">
                                Ask
                            </span>
                            <ChevronDown
                                className={cn(
                                    "size-4 transition-transform",
                                    isAskOpen && "rotate-180"
                                )}
                            />
                        </button>
                    ) : (
                        <ProtectedNavLink prefetch={false}
                            href="/ask"
                            title="Ask"
                            aria-current={isAskSectionActive ? "page" : undefined}
                            className={cn(
                                "w-full flex items-center h-12 px-4 app-focus-inset transition-colors text-muted-foreground hover:text-foreground hover:bg-accent/50 justify-center",
                                isAskSectionActive && activeRouteClass
                            )}
                        >
                            <AskAIIcon className={cn("size-5 flex-shrink-0", isAskSectionActive && "text-selection-ink")} />
                        </ProtectedNavLink>
                    )}

                    {isExpanded && isAskOpen && (
                        <div className="ml-4 space-y-1">
                            <ProtectedNavLink prefetch={false}
                                href="/ask"
                                aria-current={isAskMyLibraryActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center h-10 px-4 app-focus-inset transition-colors rounded-md",
                                    isAskMyLibraryActive
                                        ? "text-selection-ink bg-selection-surface"
                                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                )}
                            >
                                <BooksIcon className="size-4 mr-3 flex-shrink-0" weight="duotone" />
                                <span className="text-sm whitespace-nowrap flex-1">Library</span>
                            </ProtectedNavLink>

                            <ProtectedNavLink prefetch={false}
                                href="/notes?ask=1"
                                aria-current={isAskTheseNotesActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center h-10 px-4 app-focus-inset transition-colors rounded-md",
                                    isAskTheseNotesActive
                                        ? "text-selection-ink bg-selection-surface"
                                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                                )}
                            >
                                <NotebookIcon className="size-4 mr-3 flex-shrink-0" weight="duotone" />
                                <span className="text-sm whitespace-nowrap flex-1">Current Notes</span>
                            </ProtectedNavLink>
                        </div>
                    )}
                </div>
            </nav>

            {/* Sign In / User Profile */}
            {isAuthLoading ? (
                <div className="p-4">
                    <div
                        aria-hidden="true"
                        className={cn(
                            "flex items-center rounded-md border border-border bg-secondary/50 animate-pulse",
                            isExpanded ? "h-10 px-4" : "h-10 w-10 mx-auto justify-center"
                        )}
                    >
                        <div className="h-6 w-6 rounded-full bg-background/60" />
                        {isExpanded ? <div className="ml-3 h-3 w-20 rounded bg-background/60" /> : null}
                    </div>
                </div>
            ) : !user ? (
                <div className="p-4">
                    <SignInLink
                        className={cn(
                            "flex items-center h-10 rounded-md bg-primary text-primary-foreground font-medium transition-colors hover:bg-primary/90",
                            isExpanded ? "justify-center px-4" : "justify-center w-10 mx-auto"
                        )}
                    >
                        {isExpanded ? "Sign In" : "→"}
                    </SignInLink>
                </div>
            ) : (
                <div className="p-4">
                    <Link prefetch={false}
                        href="/profile"
                        className={cn(
                            "flex items-center gap-3 p-2 rounded-md hover:bg-accent transition-colors group",
                            isExpanded ? "justify-start" : "justify-center"
                        )}
                    >
                        <div className="size-8 rounded-full bg-secondary flex items-center justify-center overflow-hidden border border-border flex-shrink-0 relative">
                            {(user.user_metadata?.avatar_icon || user.user_metadata?.avatar_url) ? (
                                <Image
                                    src={avatarSrc!}
                                    alt={user.user_metadata.full_name || "User"}
                                    fill
                                    sizes="32px"
                                    unoptimized
                                    className="object-cover rounded-full"
                                />
                            ) : (
                                <span className="text-xs font-medium text-secondary-foreground">
                                    {(user.email?.[0] || "U").toUpperCase()}
                                </span>
                            )}
                        </div>

                        <div
                            className={cn(
                                "flex flex-col overflow-hidden transition-all duration-300",
                                isExpanded ? "opacity-100 flex-1" : "opacity-0 w-0 hidden"
                            )}
                        >
                            <span className="text-sm font-medium text-foreground truncate">
                                {user.user_metadata?.full_name || "My Profile"}
                            </span>
                            <span className="text-xs text-muted-foreground truncate">
                                View Account
                            </span>
                        </div>
                    </Link>
                </div>
            )}
        </aside>
    );
}
