"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { beginSearchJourney, resolveSearchFilterHref } from "@/lib/search-journey-measurement";

interface SearchSortSelectProps {
    value: "recent" | "popular";
    recentHref: string;
    popularHref: string;
}

export function SearchSortSelect({ value, recentHref, popularHref }: SearchSortSelectProps) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const Indicator = pending ? Loader2 : ChevronDown;

    return (
        <div className="relative sm:hidden">
            <select
                aria-label="Sort by"
                aria-busy={pending}
                value={value}
                onChange={(event) => {
                    const sort = event.target.value;
                    const href = resolveSearchFilterHref(sort === "popular" ? popularHref : recentHref, "sort", sort);
                    beginSearchJourney(href, "filter", "select", "sort");
                    startTransition(() => router.push(href));
                }}
                className="app-field app-focus h-11 w-full appearance-none rounded-full border bg-secondary/30 pl-3.5 pr-8 text-sm font-medium text-foreground"
            >
                <option value="recent">Newest</option>
                <option value="popular">Popular</option>
            </select>
            <Indicator aria-hidden="true" className={`pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground ${pending ? "motion-safe:animate-spin" : ""}`} />
        </div>
    );
}
