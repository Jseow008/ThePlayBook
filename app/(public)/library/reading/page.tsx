"use client";

import { Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Clock } from "lucide-react";
import { toast } from "sonner";
import { LibraryToolbar } from "@/components/ui/LibraryToolbar";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { UnavailableLibraryItems } from "@/components/ui/UnavailableLibraryItems";
import { ContentCard } from "@/components/ui/ContentCard";
import { useBatchContentItems } from "@/hooks/use-content-queries";
import {
    LIBRARY_CARD_GRID_CLASS,
    LibraryGridSkeleton,
    LibraryStatBadge,
    LibraryToolbarSkeleton,
} from "@/components/ui/LibraryLoadingStates";

/**
 * Continue Reading Page
 * 
 * Shows all items the user has started reading but not completed with filters.
 */
export default function ContinueReadingPage() {
    return (
        <Suspense fallback={<LibraryGridSkeleton />}>
            <ContinueReadingContent />
        </Suspense>
    );
}

function ContinueReadingContent() {
    const { archiveFromProgressList, getProgress, inProgressIds, isLoaded, restoreProgressListArchive } = useReadingProgress();

    // Filter/Sort State
    const searchParams = useSearchParams();
    const filter = searchParams.get("filter");
    const sort = searchParams.get("sort");
    const activeFilter = filter && ["book", "podcast", "article", "video"].includes(filter) ? filter : "all";
    const activeSort = sort === "oldest" || sort === "title" ? sort : "newest";

    function updateSelection(key: "filter" | "sort", value: string) {
        // Read the current URL so rapid changes preserve each other's selection.
        const url = new URL(window.location.href);
        if (value === "all" || value === "newest") url.searchParams.delete(key);
        else url.searchParams.set(key, value);
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
    const setActiveFilter = (value: string) => updateSelection("filter", value);
    const setActiveSort = (value: string) => updateSelection("sort", value);

    const {
        data: allItems = [],
        isError,
        isLoading,
        isFetching,
        isPlaceholderData,
        refetch,
    } = useBatchContentItems(inProgressIds, { enabled: isLoaded });
    const isPageLoading = !isLoaded || isLoading;
    const shouldShowLibraryControls = isPageLoading || inProgressIds.length > 0;
    const availableIds = new Set(allItems.map((item) => item.id));
    const unavailableIds = inProgressIds.filter((id) => !availableIds.has(id));


    // Apply Filters & Sort
    const filteredItems = useMemo(() => {
        let items = [...allItems];

        // 1. Filter by Type
        if (activeFilter !== "all") {
            items = items.filter(item => item.type === activeFilter);
        }

        const orderById = new Map(inProgressIds.map((id, index) => [id, index]));

        // 2. Sort
        items.sort((a, b) => {
            if (activeSort === "title") {
                return a.title.localeCompare(b.title);
            }
            const indexA = (orderById.get(a.id) ?? -1);
            const indexB = (orderById.get(b.id) ?? -1);
            if (activeSort === "newest") return indexA - indexB;
            if (activeSort === "oldest") return indexB - indexA;
            return 0;
        });

        return items;
    }, [allItems, activeFilter, activeSort, inProgressIds]);

    return (
        <div className="min-h-screen bg-background pb-20">
            <div className="max-w-7xl mx-auto px-6 lg:px-16 py-8 md:py-12">


                {/* Header */}
                <div className="flex flex-col gap-2 mb-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <h1 className="text-3xl font-bold text-foreground font-display tracking-tight leading-tight">Continue Reading</h1>
                        </div>

                        {/* Stats Summary */}
                        {shouldShowLibraryControls && (
                            <LibraryStatBadge
                                count={inProgressIds.length}
                                label={allItems.length === 1 ? "Item in Progress" : "Items in Progress"}
                                isLoading={isPageLoading}
                            />
                        )}
                    </div>
                    <p className="text-muted-foreground">
                        Pick up where you left off
                    </p>
                </div>

                {/* Toolbar */}
                {shouldShowLibraryControls && (
                    <div className="mb-8">
                        {isPageLoading ? (
                            <LibraryToolbarSkeleton className="w-full" showSearch={false} />
                        ) : (
                            <LibraryToolbar
                                showSearch={false}
                                activeFilter={activeFilter}
                                onFilterChange={setActiveFilter}
                                activeSort={activeSort}
                                onSortChange={setActiveSort}
                                newestLabel="Recently read"
                                oldestLabel="Least recently read"
                                className="w-full"
                            />
                        )}
                    </div>
                )}

                {!isPageLoading && isFetching && (
                    <p role="status" className="mb-4 text-sm text-muted-foreground">Updating your library…</p>
                )}

                {!isPageLoading && !isError && !isFetching && !isPlaceholderData && (
                    <UnavailableLibraryItems
                        ids={unavailableIds}
                        getProgress={getProgress}
                        removeLabel="Hide from Continue Reading"
                        onRemove={(id) => {
                            archiveFromProgressList(id, "reading");
                            toast.success("Archived from List", { action: {
                                label: "Undo",
                                onClick: () => restoreProgressListArchive(id, "reading"),
                            } });
                        }}
                    />
                )}

                {/* Content */}
                <div>
                    {isPageLoading ? (
                        <LibraryGridSkeleton />
                    ) : isError && allItems.length === 0 ? (
                        <div role="alert" className="app-message flex flex-col items-center justify-center py-2 text-center border border-dashed app-divider rounded-2xl bg-secondary/5 sm:py-20">
                            <div className="inline-flex items-center justify-center p-6 bg-secondary/30 rounded-full mb-6 border border-border/70">
                                <AlertCircle className="size-10 text-muted-foreground" />
                            </div>
                            <h2 className="text-xl font-semibold text-foreground mb-2">
                                We couldn&apos;t load your progress
                            </h2>
                            <p className="text-muted-foreground mb-6 max-w-sm sm:mb-8">
                                Your in-progress items are still saved. Try again in a moment.
                            </p>
                            <button
                                onClick={() => { void refetch(); }}
                                className="inline-flex items-center h-11 px-6 rounded-full bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                            >
                                Retry
                            </button>
                        </div>
                    ) : allItems.length === 0 && inProgressIds.length === 0 ? (
                        <div role="status" className="app-message flex flex-col items-center justify-center py-2 text-center border border-dashed app-divider rounded-2xl bg-secondary/5 sm:py-20">
                            <div className="inline-flex items-center justify-center p-6 bg-secondary/30 rounded-full mb-6 border border-border/70">
                                <Clock className="size-10 text-muted-foreground" />
                            </div>
                            <h2 className="text-xl font-semibold text-foreground mb-2">
                                No reading in progress
                            </h2>
                            <p className="text-muted-foreground mb-6 max-w-sm sm:mb-8">
                                Start reading any content and your progress will be saved here automatically.
                            </p>
                            <Link
                                href="/browse"
                                className="inline-flex items-center h-11 px-6 rounded-full bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                            >
                                Browse Library
                            </Link>
                        </div>
                    ) : allItems.length === 0 ? null : filteredItems.length === 0 ? (
                        <div role="status" className="app-message text-center py-20">
                            <p className="text-muted-foreground">No items match this filter.</p>
                            <button
                                onClick={() => setActiveFilter("all")}
                                className="app-action mt-3 inline-flex h-9 items-center rounded-full border border-border/70 bg-secondary/30 px-4 text-sm text-foreground hover:bg-secondary/50 transition-colors"
                            >
                                Clear filters
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="mb-4 flex items-center justify-between">
                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                                    Showing {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
                                </p>
                            </div>
                            <div className={LIBRARY_CARD_GRID_CLASS}>
                                {filteredItems.map((item) => {
                                    const progress = getProgress(item.id);
                                    const total = progress?.totalSegments ?? 0;
                                    const completed = Math.min(progress?.completed?.length ?? 0, total);
                                    return (
                                        <div key={item.id}>
                                            <ContentCard
                                                item={item}
                                                navigationMode="resume"
                                                titleDensity="app-compact"
                                                showDesktopQuickActions
                                                desktopQuickAction="resume"
                                                removeIcon="archive"
                                                removeLabel="Hide from Continue Reading"
                                                onRemove={(id) => {
                                                    archiveFromProgressList(id, "reading");
                                                    toast.success("Archived from List", {
                                                        action: {
                                                            label: "Undo",
                                                            onClick: () => restoreProgressListArchive(id, "reading"),
                                                        },
                                                    });
                                                }}
                                            />
                                            <p className="mt-2 text-xs text-muted-foreground">
                                                {total > 0 ? `${completed} of ${total} sections completed` : "Reading in progress"}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
