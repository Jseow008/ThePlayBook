/**
 * Search Page
 * 
 * Search titles and authors, optionally including passages.
 * Supports filtering by category and type.
 */

import { pageTitle } from "@/lib/brand";
import { buildWebsiteMetadata } from "@/lib/seo";
import {
    CATALOG_SEARCH_CATEGORY_MAX_LENGTH,
    CATALOG_SEARCH_CURSOR_MAX_LENGTH,
    CATALOG_SEARCH_QUERY_MAX_LENGTH,
    normalizeCatalogSearchType,
    resolveCatalogSearchCategories,
    searchPublicCatalog,
    SEARCHABLE_TYPES,
} from "@/lib/server/public-catalog-search";
import { getPopularCatalogItems, getRecentCatalogPage } from "@/lib/server/search-catalog";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { SearchInput } from "@/components/ui/SearchInput";
import { SearchFilterLink } from "@/components/ui/SearchFilterLink";
import { Suspense } from "react";
import { SearchTopicSelect } from "@/components/ui/SearchTopicSelect";
import {
    CANONICAL_CONTENT_CATEGORIES,
    CURATED_SEARCH_TOPICS,
    isContentCategory,
    normalizeContentCategoryLabel,
} from "@/lib/content-categories";
import {
    buildSearchHref,
    formatTypeLabel,
    normalizeCatalogSort,
    normalizePage,
    PopularCatalog,
    RecentCatalog,
    ResultsSkeleton,
    SearchResults,
} from "./search-components";

export const metadata = buildWebsiteMetadata({
    title: pageTitle("Search"),
    description: "Search Netflux summaries by title, author, topic or passage.",
    path: "/search",
});

interface SearchPageProps {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const MORE_SEARCH_TOPICS = CANONICAL_CONTENT_CATEGORIES.filter((topic) => !CURATED_SEARCH_TOPICS.includes(topic));

export default async function SearchPage({ searchParams }: SearchPageProps) {
    const { q, category, type, sort, page, cursor: rawCursor, inside: scope } = await searchParams;
    const inside = scope === "1";
    const query = typeof q === "string" ? q.slice(0, CATALOG_SEARCH_QUERY_MAX_LENGTH) : undefined;
    const cursor = typeof rawCursor === "string" && rawCursor.length <= CATALOG_SEARCH_CURSOR_MAX_LENGTH ? rawCursor : undefined;
    const selectedType = normalizeCatalogSearchType(typeof type === "string" ? type : undefined);
    const selectedTypeParam = selectedType ?? undefined;
    const selectedSort = normalizeCatalogSort(typeof sort === "string" ? sort : undefined);
    const selectedPage = normalizePage(typeof page === "string" ? page : undefined);
    const validCategory = typeof category === "string" && category.length <= CATALOG_SEARCH_CATEGORY_MAX_LENGTH;
    const normalizedCategory = normalizeContentCategoryLabel(validCategory ? category : undefined);
    const selectedTopicLabel = isContentCategory(normalizedCategory) ? normalizedCategory : undefined;
    const hasContentSearch = q !== undefined
        && (typeof q !== "string" || q.length > CATALOG_SEARCH_QUERY_MAX_LENGTH || q.trim().length > 0);

    if (category && !selectedTopicLabel && (validCategory || !hasContentSearch)) {
        redirect(buildSearchHref({ inside, query, type: selectedTypeParam, sort: selectedSort }));
    }

    const searchResponse = hasContentSearch
        ? headers().then((requestHeaders) => searchPublicCatalog({
            q,
            category,
            type,
            inside: scope,
            cursor: rawCursor,
        }, { headers: requestHeaders, nextUrl: { pathname: "/search" } }, "/search"))
        : null;
    const preloadedRecentPage = !hasContentSearch && selectedSort === "recent" && !selectedTopicLabel
        ? getRecentCatalogPage({ categoryValues: [], type: selectedType, page: selectedPage })
        : undefined;
    const preloadedPopular = !hasContentSearch && selectedSort === "popular" && !selectedTopicLabel
        ? getPopularCatalogItems({ categoryValues: [], type: selectedType })
        : undefined;
    void searchResponse?.catch(() => undefined);
    void preloadedRecentPage?.catch(() => undefined);
    void preloadedPopular?.catch(() => undefined);

    const selectedTopicValues = !searchResponse && selectedTopicLabel
        ? await resolveCatalogSearchCategories(selectedTopicLabel)
        : [];

    return (
        <div className="min-h-screen bg-background pb-5 md:pb-6 lg:pb-16">
            <div className="max-w-7xl mx-auto px-6 lg:px-16 py-5 md:py-8">

                <div className="flex flex-col gap-2 mb-3 md:mb-4 mt-1 md:mt-3">
                    <h1 className="text-3xl font-bold text-foreground font-display tracking-tight leading-tight">
                        {selectedTopicLabel ? `${selectedTopicLabel} Content` : "Find Content"}
                    </h1>
                </div>

                {/* Smart Search Input */}
                <div className="max-w-4xl w-full mb-4 md:mb-5 relative z-20">
                    <SearchInput
                        inside={inside}
                        initialQuery={query || ""}
                        category={selectedTopicLabel}
                        type={selectedTypeParam}
                        placeholder={selectedTopicLabel ? `Search in ${selectedTopicLabel}...` : inside ? "Search titles, authors or passages..." : "Search by title or author..."}
                    />
                </div>

                {/* Type Filters */}
                <div className="mb-6 md:mb-8 lg:mb-5">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
                        Type
                    </p>
                    <div className="flex flex-wrap justify-start gap-x-2 sm:gap-y-2">
                        {[undefined, ...SEARCHABLE_TYPES].map((choice) => {
                            const isActive = selectedType === choice;

                            return (
                                <div key={choice ?? "all"} className="flex min-h-11 items-center sm:contents">
                                    <SearchFilterLink
                                        filterParam="type"
                                        filterValue={choice}
                                        aria-current={isActive ? "true" : undefined}
                                        href={buildSearchHref({
                                            inside,
                                            query,
                                            category: selectedTopicLabel,
                                            type: choice,
                                            sort: selectedSort,
                                        })}
                                        className={`touch-target-44 px-3.5 md:px-4 py-1.5 rounded-full text-sm font-medium transition-all border ${isActive
                                            ? "bg-primary text-primary-foreground border-primary"
                                            : "bg-secondary/30 text-muted-foreground border-transparent hover:bg-secondary/50 hover:text-foreground"
                                            }`}
                                    >
                                        {choice ? formatTypeLabel(choice) : "All"}
                                    </SearchFilterLink>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="mb-6 md:mb-8 lg:mb-5">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
                        Topics
                    </p>
                    <div className="sm:hidden">
                        <SearchTopicSelect
                            query={query}
                            type={selectedTypeParam}
                            sort={selectedSort}
                            value={selectedTopicLabel ?? ""}
                            options={[...CANONICAL_CONTENT_CATEGORIES]}
                            variant="all-topics"
                        />
                    </div>
                    <div className="hidden flex-wrap justify-start gap-2 sm:flex">
                        <SearchFilterLink
                            filterParam="category"
                            aria-current={!selectedTopicLabel ? "true" : undefined}
                            href={buildSearchHref({
                                inside,
                                query,
                                type: selectedTypeParam,
                                sort: selectedSort,
                            })}
                            className={`px-3.5 md:px-4 py-1.5 rounded-full text-sm font-medium transition-all border ${!selectedTopicLabel
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-secondary/30 text-muted-foreground border-transparent hover:bg-secondary/50 hover:text-foreground"
                                }`}
                        >
                            All topics
                        </SearchFilterLink>

                        {CURATED_SEARCH_TOPICS.map((topic) => {
                            const isActive = selectedTopicLabel === topic;

                            return (
                                <SearchFilterLink
                                    key={topic}
                                    filterParam="category"
                                    filterValue={topic}
                                    aria-current={isActive ? "true" : undefined}
                                    href={buildSearchHref({
                                        inside,
                                        query,
                                        category: topic,
                                        type: selectedTypeParam,
                                        sort: selectedSort,
                                    })}
                                    className={`px-3.5 md:px-4 py-1.5 rounded-full text-sm font-medium transition-all border ${isActive
                                        ? "bg-primary text-primary-foreground border-primary"
                                        : "bg-secondary/30 text-muted-foreground border-transparent hover:bg-secondary/50 hover:text-foreground"
                                        }`}
                                >
                                    {topic}
                                </SearchFilterLink>
                            );
                        })}

                        <SearchTopicSelect
                            query={query}
                            type={selectedTypeParam}
                            sort={selectedSort}
                            value={selectedTopicLabel && !CURATED_SEARCH_TOPICS.includes(selectedTopicLabel)
                                ? selectedTopicLabel
                                : ""}
                            options={MORE_SEARCH_TOPICS}
                        />
                    </div>
                </div>

                {!hasContentSearch ? (
                    <div className="mb-6 border-b border-border pb-3 md:mb-8 lg:mb-5">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
                            Sort by
                        </p>
                        <div className="flex items-center gap-2">
                            <SearchFilterLink
                                filterParam="sort"
                                filterValue="recent"
                                href={buildSearchHref({
                                    inside,
                                    category: selectedTopicLabel,
                                    type: selectedTypeParam,
                                    sort: "recent",
                                })}
                                aria-current={selectedSort === "recent" ? "page" : undefined}
                                className={`focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                                    selectedSort === "recent"
                                        ? "bg-primary text-primary-foreground"
                                        : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                                }`}
                            >
                                Newest
                            </SearchFilterLink>
                            <SearchFilterLink
                                filterParam="sort"
                                filterValue="popular"
                                href={buildSearchHref({
                                    inside,
                                    category: selectedTopicLabel,
                                    type: selectedTypeParam,
                                    sort: "popular",
                                })}
                                aria-current={selectedSort === "popular" ? "page" : undefined}
                                className={`focus-ring rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                                    selectedSort === "popular"
                                        ? "bg-primary text-primary-foreground"
                                        : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                                }`}
                            >
                                Popular
                            </SearchFilterLink>
                        </div>
                    </div>
                ) : null}

                {/* Results */}
                {searchResponse ? (
                    <Suspense fallback={<ResultsSkeleton />}>
                        <SearchResults
                            inside={inside}
                            query={query}
                            categoryLabel={selectedTopicLabel}
                            type={selectedTypeParam}
                            cursor={cursor}
                            response={searchResponse}
                        />
                    </Suspense>
                ) : selectedSort === "recent" ? (
                    <Suspense fallback={<ResultsSkeleton />}>
                        <RecentCatalog
                            inside={inside}
                            categoryLabel={selectedTopicLabel}
                            categoryValues={selectedTopicValues}
                            type={selectedType}
                            page={selectedPage}
                            preloadedPage={preloadedRecentPage}
                        />
                    </Suspense>
                ) : (
                    <Suspense fallback={<ResultsSkeleton />}>
                        <PopularCatalog
                            inside={inside}
                            categoryLabel={selectedTopicLabel}
                            categoryValues={selectedTopicValues}
                            type={selectedType}
                            preloadedItems={preloadedPopular}
                        />
                    </Suspense>
                )}
            </div>
        </div>
    );
}
