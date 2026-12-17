import { cn } from "@/lib/utils";

export const LIBRARY_CARD_GRID_CLASS = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4 gap-4 md:gap-6";
const LIBRARY_FILTER_SKELETON_WIDTHS = ["w-10", "w-14", "w-[4.5rem]", "w-16", "w-14"] as const;

export function LibraryStatBadge({
    count,
    label,
    isLoading,
}: {
    count: number;
    label: string;
    isLoading: boolean;
}) {
    if (isLoading) {
        return (
            <div
                aria-hidden="true"
                className="hidden h-7 w-32 animate-pulse rounded-full border border-border/50 app-skeleton bg-secondary/30 sm:flex"
            />
        );
    }

    return (
        <div className="hidden items-center gap-2 rounded-full border app-divider bg-secondary/30 px-3 py-1 text-sm text-muted-foreground sm:flex">
            <span className="font-bold text-foreground">{count}</span>
            <span className="text-xs uppercase tracking-wider">{label}</span>
        </div>
    );
}

export function LibraryToolbarSkeleton({ className, showSearch = true, compact = false }: { className?: string; showSearch?: boolean; compact?: boolean }) {
    return (
        <div
            aria-hidden="true"
            className={cn("flex flex-col gap-2.5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-3", compact && "py-0", className)}
        >
            {showSearch && <div className="h-10 w-full animate-pulse rounded-full border border-border/60 app-skeleton bg-secondary/40 lg:w-64" />}
            <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:flex-nowrap lg:gap-3">
                <div className={cn("flex flex-wrap gap-2 lg:rounded-full lg:border lg:border-border/60 lg:bg-secondary/25 lg:p-1", compact && "max-lg:contents")}>
                    {LIBRARY_FILTER_SKELETON_WIDTHS.map((width, index) => (
                        <div key={`${width}-${index}`} className={compact ? "flex h-11 items-center lg:contents" : "contents"}>
                            <div
                                data-testid="library-filter-skeleton"
                                className={cn("h-8 animate-pulse rounded-full border border-border/60 app-skeleton bg-secondary/25", width)}
                            />
                        </div>
                    ))}
                </div>
                <div className="flex h-11 w-28 shrink-0 items-center lg:h-9">
                    <div className="h-8 w-full animate-pulse rounded-full border border-border/60 app-skeleton bg-secondary/25 lg:h-9" />
                </div>
            </div>
        </div>
    );
}

export function LibraryGridSkeleton({ count = 8 }: { count?: number }) {
    return (
        <div role="status" aria-label="Loading library" className={LIBRARY_CARD_GRID_CLASS}>
            {[...Array(count)].map((_, index) => (
                <div
                    key={index}
                    className="aspect-[2/3] animate-pulse rounded-md app-skeleton bg-secondary/50"
                />
            ))}
        </div>
    );
}
