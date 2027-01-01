"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X, Clock } from "lucide-react";
import { SearchBox } from "@/components/ui/SearchBox";
import { cn } from "@/lib/utils";
import { beginSearchJourney, resetSearchIdentity, resolveSearchFilterHref, resolveSearchQueryHref, setSearchDraftQuery } from "@/lib/search-journey-measurement";

import { useAuthUser } from "@/hooks/useAuthUser";
import { getStorageScope } from "@/lib/local-user-storage";

const MAX_RECENT_SEARCHES = 5;
const SEARCH_DEBOUNCE_MS = 600;

function normalizeQuery(value: string) {
    return value.trim();
}

function parseRecentSearches(rawValue: string | null) {
    if (!rawValue) {
        return [];
    }

    try {
        const parsed = JSON.parse(rawValue);
        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
            .filter((item, index, items) => items.findIndex((candidate) => candidate.toLowerCase() === item.toLowerCase()) === index)
            .slice(0, MAX_RECENT_SEARCHES);
    } catch {
        return [];
    }
}

interface SearchInputProps {
    initialQuery?: string;
    inside?: boolean;
    category?: string;
    type?: string;
    placeholder?: string;
    autoFocus?: boolean;
}

export function SearchInput({
    initialQuery = "",
    inside,
    category,
    type,
    placeholder = "Search by title or author...",
    autoFocus = false
}: SearchInputProps) {
    const router = useRouter();
    const [, startTransition] = useTransition();
    const [searchInside, setSearchInside] = useOptimistic(inside === true);

    const [query, setQuery] = useState(initialQuery);
    const [isFocused, setIsFocused] = useState(false);
    const user = useAuthUser();
    const historyKey = user === undefined ? null : `netflux_recent_searches:v2:${getStorageScope(user?.id)}`;
    const [history, setHistory] = useState<{ key: string; terms: string[] } | null>(null);
    const recentSearches = history?.key === historyKey ? history.terms : [];
    const inputRef = useRef<HTMLInputElement>(null);
    const debounceRef = useRef<NodeJS.Timeout | null>(null);
    const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const latestQueryRef = useRef(initialQuery);
    const isFocusedRef = useRef(false);
    const pendingSearchQueryRef = useRef<string | null>(null);
    const draftQueryRef = useRef<string | null>(null);

    const resettingRoute = useRef(false);
    const confirmedOwner = useRef(historyKey);

    useLayoutEffect(() => {
        // A loading session is not a sign-out. Preserve the first lookup and token refreshes.
        if (!historyKey) return;
        const previous = confirmedOwner.current;
        confirmedOwner.current = historyKey;
        if (!previous || previous === historyKey) return;

        if (debounceRef.current !== null) clearTimeout(debounceRef.current);
        debounceRef.current = null;
        const resetRoute = Boolean(initialQuery || pendingSearchQueryRef.current || new URLSearchParams(window.location.search).has("q"));
        pendingSearchQueryRef.current = null;
        latestQueryRef.current = "";
        resetSearchIdentity();
        // Treat the clear as a newer draft until the old results have left the route.
        resettingRoute.current = resetRoute;
        draftQueryRef.current = resetRoute ? "" : null;
        if (resetRoute) {
            setSearchDraftQuery("");
            router.replace("/search");
        }
        setQuery("");
    }, [historyKey, initialQuery, router]);

    useEffect(() => () => {
        if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
        setSearchDraftQuery(null);
    }, []);

    useEffect(() => {
        if (!historyKey) return;
        // The old, unscoped list has no provable owner. Never import it.
        try {
            setHistory({ key: historyKey, terms: parseRecentSearches(localStorage.getItem(historyKey)) });
        } catch {
            setHistory(null);
        }
    }, [historyKey]);

    const updateHistory = useCallback((term: string, remove = false) => {
        if (!historyKey || !term.trim()) return;
        const current = history?.key === historyKey ? history.terms : [];
        const filtered = current.filter(s => s.toLowerCase() !== term.toLowerCase());
        const terms = remove ? filtered : [term, ...filtered].slice(0, MAX_RECENT_SEARCHES);
        setHistory({ key: historyKey, terms });
        try {
            localStorage.setItem(historyKey, JSON.stringify(terms));
        } catch {
            // Search remains usable without persistent storage.
        }
    }, [history, historyKey]);

    useEffect(() => {
        if (!initialQuery) resettingRoute.current = false;
        const normalizedInitialQuery = normalizeQuery(initialQuery);
        const normalizedCurrentQuery = normalizeQuery(latestQueryRef.current);
        const pendingSearchQuery = pendingSearchQueryRef.current;

        if (draftQueryRef.current !== null) {
            if (normalizedInitialQuery !== normalizeQuery(draftQueryRef.current)) return;
            draftQueryRef.current = null;
            setSearchDraftQuery(null);
        }

        if (pendingSearchQuery !== null) {
            if (normalizedInitialQuery === pendingSearchQuery) {
                pendingSearchQueryRef.current = null;

                if (normalizedCurrentQuery !== pendingSearchQuery) {
                    return;
                }

                latestQueryRef.current = initialQuery;
                setQuery(initialQuery);
                return;
            }

            if (normalizedCurrentQuery === pendingSearchQuery) {
                return;
            }
        }

        if (isFocusedRef.current && normalizedInitialQuery !== normalizedCurrentQuery) {
            return;
        }

        latestQueryRef.current = initialQuery;
        setQuery(initialQuery);
    }, [initialQuery]);

    const buildSearchHref = useCallback((searchQuery: string) => {
        const params = new URLSearchParams();

        if (searchQuery.trim()) params.set("q", searchQuery.trim());
        if (inside) params.set("inside", "1");
        if (category) params.set("category", category);
        if (type && type.toLowerCase() !== "all") params.set("type", type.toLowerCase());

        const search = params.toString();
        return search ? `/search?${search}` : "/search";
    }, [inside, category, type]);

    // Navigate to search results
    const performSearch = useCallback((
        searchQuery: string,
        { saveHistory = true, replace = false, trigger = "submit" }: {
            saveHistory?: boolean;
            replace?: boolean;
            trigger?: "submit" | "debounced" | "recent" | "clear";
        } = {}
    ) => {
        resettingRoute.current = false;
        const normalizedSearchQuery = normalizeQuery(searchQuery);
        pendingSearchQueryRef.current = normalizedSearchQuery === normalizeQuery(initialQuery)
            ? null
            : normalizedSearchQuery;

        if (saveHistory && normalizedSearchQuery) {
            updateHistory(normalizedSearchQuery);
        }

        const href = resolveSearchQueryHref(buildSearchHref(searchQuery), searchQuery);
        draftQueryRef.current = null;
        setSearchDraftQuery(null);
        beginSearchJourney(href, "query", trigger);
        if (replace) {
            router.replace(href);
            return;
        }

        router.push(href);
    }, [buildSearchHref, initialQuery, router, updateHistory]);

    // Debounced search on input change
    useEffect(() => {
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
        }

        if (latestQueryRef.current !== query || resettingRoute.current) return;
        if (query.trim() !== initialQuery.trim()) {
            debounceRef.current = setTimeout(() => {
                debounceRef.current = null;
                performSearch(query, { saveHistory: false, replace: true, trigger: "debounced" });
            }, SEARCH_DEBOUNCE_MS);
        }

        return () => {
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
            }
        };
    }, [initialQuery, performSearch, query]);

    // Handle form submission (Enter key)
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
        }
        performSearch(query, { saveHistory: true });
        inputRef.current?.blur();
    };

    // Handle recent search click
    const handleRecentClick = (term: string) => {
        latestQueryRef.current = term;
        setQuery(term);
        performSearch(term, { saveHistory: true, trigger: "recent" });
        isFocusedRef.current = false;
        setIsFocused(false);
    };

    // Clear search
    const handleClear = () => {
        latestQueryRef.current = "";
        setQuery("");
        inputRef.current?.focus();
        performSearch("", { saveHistory: false, replace: true, trigger: "clear" });
    };

    // Clear a specific recent search
    const removeRecentSearch = (term: string, e: React.MouseEvent) => {
        e.stopPropagation();
        updateHistory(term, true);
    };

    const showRecent = isFocused && !query.trim() && recentSearches.length > 0;

    return (
        <div className="relative w-full">
            <form onSubmit={handleSubmit}>
                <div className="relative">
                    <SearchBox
                        searchIconClassName="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground pointer-events-none"
                        clear={{
                            label: "Clear search",
                            onClick: handleClear,
                            buttonClassName: "absolute right-4 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors",
                            iconClassName: "size-5",
                        }}
                        ref={inputRef}
                        type="search"
                        value={query}
                        onChange={(e) => {
                            resettingRoute.current = false;
                            latestQueryRef.current = e.target.value;
                            draftQueryRef.current = e.target.value;
                            setSearchDraftQuery(e.target.value);
                            setQuery(e.target.value);
                        }}
                        onFocus={() => {
                            if (blurTimerRef.current !== null) {
                                clearTimeout(blurTimerRef.current);
                                blurTimerRef.current = null;
                            }
                            isFocusedRef.current = true;
                            setIsFocused(true);
                        }}
                        onBlur={() => {
                            isFocusedRef.current = false;
                            if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
                            blurTimerRef.current = setTimeout(() => {
                                blurTimerRef.current = null;
                                setIsFocused(false);
                            }, 200);
                        }}
                        placeholder={placeholder}
                        autoFocus={autoFocus}
                        aria-label={category ? `Search in ${category}` : "Search content"}
                        autoComplete="off"
                        enterKeyHint="search"
                        spellCheck={false}
                        className={cn(
                            "w-full h-14 pl-12 pr-12 placeholder-shown:pr-3 max-sm:placeholder:text-base rounded-xl bg-card border text-foreground placeholder:text-muted-foreground",
                            "app-focus app-field text-lg text-ellipsis",
                            "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-results-button]:appearance-none [&::-webkit-search-results-decoration]:appearance-none",
                            "transition-colors duration-200"
                        )}
                    />
                </div>
            </form>
            {inside !== undefined && (
                <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={searchInside} onChange={(event) => {
                        const href = resolveSearchFilterHref(buildSearchHref(query), "inside", event.target.checked ? "1" : undefined);
                        beginSearchJourney(href, "filter", "select", "other");
                        const checked = event.target.checked;
                        startTransition(() => {
                            setSearchInside(checked);
                            router.push(href, { scroll: false });
                        });
                    }} />
                    Search inside summaries
                </label>
            )}

            {/* Recent Searches Dropdown */}
            {showRecent && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="px-4 py-2 border-b app-divider">
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                            Recent Searches
                        </span>
                    </div>
                    <ul>
                        {recentSearches.map((term, idx) => (
                            <li key={idx}>
                                <div className="group relative flex items-center w-full hover:bg-accent/50 transition-colors">
                                    <button
                                        type="button"
                                        onClick={() => handleRecentClick(term)}
                                        className="flex-1 flex items-center gap-3 px-4 py-3 text-left min-w-0 bg-transparent border-0 app-focus-inset"
                                    >
                                        <Clock className="size-4 text-muted-foreground flex-shrink-0" />
                                        <span className="truncate">{term}</span>
                                    </button>
                                    <div className="flex items-center pr-4">
                                        <button
                                            type="button"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={(e) => removeRecentSearch(term, e)}
                                            className="p-1 text-muted-foreground hover:text-red-500 app-focus opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all hover:bg-background rounded-full"
                                            aria-label={`Remove ${term} from recent searches`}
                                        >
                                            <X className="size-3" />
                                        </button>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
