"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen } from "lucide-react";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useBatchContentItems } from "@/hooks/use-content-queries";
import { buildReadPath } from "@/lib/content-paths";
import { ResilientImage } from "@/components/ui/ResilientImage";
import { cn } from "@/lib/utils";
import { browseReadingDaysKey, type ActivityDay } from "@/lib/browse-reading-days";

export function BrowseReadingPanel() {
    const authUser = useAuthUser();
    const { getProgress, hydrationStatus, hydrationIssue, snapshotBuilding, inProgressIds, isLoaded, retryHydration, user } = useReadingProgress();
    const isAuthenticated = Boolean(authUser);
    const isReady = isAuthenticated && isLoaded && user?.id === authUser?.id;
    const resumeProgress = useMemo(() => {
        const candidates = new Map<string, { count: number; total: number } | null>();
        if (!isReady) return candidates;
        // Opening a section saves a position. Only completed sections qualify
        // a title for Browse, before the existing three-title batch limit.
        for (const id of inProgressIds) {
            const progress = getProgress(id);
            if (!progress || progress.isCompleted || progress.archivedFromLists?.reading) continue;
            const { completed, totalSegments } = progress;
            if (!Array.isArray(completed) || !completed.length) continue;
            const count = new Set(completed.filter(section => typeof section === "string" && section.trim())).size;
            if (!count || (totalSegments !== undefined && count >= totalSegments)) continue;
            candidates.set(id, totalSegments ? { count, total: totalSegments } : null);
            if (candidates.size === 3) break;
        }
        return candidates;
    }, [getProgress, inProgressIds, isReady]);
    const resumeIds = [...resumeProgress.keys()];
    const { data: resumeItems = [], isError: resumeError, isPending: resumePending, isPlaceholderData: resumeIsPlaceholder, refetch: refetchResume } = useBatchContentItems(resumeIds, {
        enabled: resumeIds.length > 0,
    });
    const preferredResumeItem = resumeItems.find((item) => item.id === resumeIds[0]) ?? null;
    const fallbackResumeItem = !resumePending && !resumeIsPlaceholder && !resumeError
        ? resumeIds.slice(1).map((id) => resumeItems.find((item) => item.id === id)).find((item) => item !== undefined) ?? null
        : null;
    const resumeItem = isReady ? preferredResumeItem ?? fallbackResumeItem : null;
    const queryKey = browseReadingDaysKey(authUser?.id ?? null);

    const { data: activityDays, isError: activityError, isPending: activityPending, refetch: refetchActivity } = useQuery({
        queryKey,
        enabled: isAuthenticated,
        queryFn: async ({ signal }): Promise<ActivityDay[]> => {
            const [, , start, end] = queryKey;
            const params = new URLSearchParams({ start, end });
            const response = await fetch(`/api/activity/history?${params}`, { signal });
            if (!response.ok) throw new Error("Could not load reading activity");
            return (await response.json()) as ActivityDay[];
        },
        staleTime: 30_000,
        retry: 1,
    });

    const daysReadThisWeek = new Set(
        activityDays?.filter((day) => day.duration_seconds > 0).map((day) => day.activity_date) ?? [],
    ).size;
    if (!isAuthenticated) {
        return null;
    }

    const progressError = hydrationStatus === "error";
    const rateLimited = hydrationIssue?.kind === "rate_limited";
    const recoveryMessage = rateLimited && hydrationIssue.retryAt
        ? `We'll retry after ${new Date(hydrationIssue.retryAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
        : hydrationIssue?.kind === "configuration" ? "Library sync needs service attention."
            : hydrationIssue?.kind === "preparing" ? "Your library is still preparing."
                : "Could not check current reading progress.";
    const sections = resumeItem ? resumeProgress.get(resumeItem.id) : null;
    const progressPercent = sections ? sections.count * 100 / sections.total : null;
    const progressLabel = progressPercent === null ? null
        : progressPercent < 1 ? "<1" : progressPercent > 99 ? ">99" : Math.round(progressPercent);
    const showResumeCard = Boolean(resumeItem) || (resumeIds.length > 0 && (resumePending || resumeIsPlaceholder || resumeError || progressError));

    return (
        <div className="px-4 md:px-6 lg:px-16" data-testid="browse-reading-panel">
            <div className={cn(
                "grid grid-cols-1 gap-2 wrap-anywhere",
                showResumeCard && "lg:items-center lg:rounded-2xl lg:border lg:border-border lg:bg-card/70 lg:shadow-[0_10px_30px_rgba(0,0,0,0.15)]",
            )}>
                {showResumeCard ? (
                    <section aria-labelledby="browse-resume-title" className="relative rounded-2xl border border-border bg-card/70 p-3 shadow-[0_10px_30px_rgba(0,0,0,0.15)] lg:min-h-0 lg:border-0 lg:bg-transparent lg:p-4 lg:shadow-none">
                        <h2 id="browse-resume-title" className={resumeItem ? "sr-only" : "font-display text-base font-semibold text-foreground lg:text-lg"}>Continue reading</h2>
                        {progressError && !resumeItem ? (
                            <div className="mt-3 flex min-h-20 flex-wrap items-center gap-3 text-sm text-muted-foreground" role="alert">
                                <span>{recoveryMessage}</span>
                                {!rateLimited && <button type="button" onClick={retryHydration} className="focus-ring touch-target-44 rounded-sm font-medium text-foreground hover:underline">Retry</button>}
                            </div>
                        ) : resumeItem ? (
                            <div className="flex min-w-0 items-center gap-3 lg:gap-4">
                                <div className="relative aspect-[2/3] w-[48px] shrink-0 overflow-hidden rounded-md bg-secondary lg:w-[44px]">
                                    {resumeItem.cover_image_url ? (
                                        <ResilientImage
                                            src={resumeItem.cover_image_url}
                                            alt=""
                                            fill
                                            sizes="(max-width: 1023px) 48px, 44px"
                                            surface="content-card"
                                            className="object-cover"
                                            fallback={<BookOpen className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />}
                                        />
                                    ) : <BookOpen className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />}
                                </div>
                                <div className="flex min-w-0 flex-1 flex-col">
                                    <div aria-hidden="true" className="mb-1 flex items-center justify-between text-xs font-semibold text-selection-ink lg:hidden">
                                        Continue reading <ArrowRight className="size-4" />
                                    </div>
                                    <p className="line-clamp-3 font-display text-sm leading-snug font-semibold text-pretty wrap-anywhere text-foreground lg:line-clamp-2 lg:text-base xl:text-lg" title={resumeItem.title}>{resumeItem.title}</p>
                                    {hydrationStatus === "hydrating" && (
                                        <p role="status" className="text-xs text-muted-foreground">Checking latest progress…</p>
                                    )}
                                    {progressPercent !== null ? (
                                        <>
                                            <div role="progressbar" aria-label={`Reading progress for ${resumeItem.title}`} aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                                                <div className="h-full rounded-full bg-selection-ink" style={{ width: `${progressPercent}%` }} />
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs text-foreground/80 tabular-nums lg:order-first lg:mt-0 lg:mb-1 lg:justify-start">
                                                <p className="lg:font-semibold lg:text-selection-ink">{progressLabel}% complete{progressError ? " · Last known progress" : ""}</p>
                                                {sections && <p>{sections.count} of {sections.total} sections</p>}
                                            </div>
                                        </>
                                    ) : <p className="mt-2 text-xs text-muted-foreground">{progressError ? "Last known progress" : "Pick up where you left off"}</p>}
                                    {progressError && <p className="mt-1 text-xs text-muted-foreground" role="status">{recoveryMessage} {!rateLimited && <button type="button" onClick={retryHydration} className="focus-ring touch-target-44 relative z-10 rounded-sm font-medium text-foreground hover:underline">Retry</button>}</p>}
                                </div>
                                <Link href={buildReadPath(resumeItem)} aria-label={`Continue reading ${resumeItem.title}`} className="focus-ring absolute inset-0 rounded-2xl lg:static lg:ml-auto lg:inline-flex lg:min-h-11 lg:shrink-0 lg:items-center lg:gap-2 lg:rounded-full lg:bg-primary lg:px-4 lg:py-2 lg:text-sm lg:font-semibold lg:text-primary-foreground lg:transition-colors lg:hover:bg-primary/90 xl:px-5">
                                    <span className="hidden lg:inline">Continue reading</span>
                                    <ArrowRight className="hidden size-4 lg:block" aria-hidden="true" />
                                </Link>
                            </div>
                        ) : resumeError ? (
                            <div className="mt-3 flex min-h-20 flex-wrap items-center gap-3 text-sm text-muted-foreground" role="alert">
                                <span>Continue reading is unavailable.</span>
                                <button type="button" onClick={() => void refetchResume()} className="focus-ring touch-target-44 rounded-sm font-medium text-foreground hover:underline">Retry</button>
                            </div>
                        ) : snapshotBuilding ? (
                            <p className="mt-3 text-sm text-muted-foreground" role="status">Preparing your library…</p>
                        ) : (
                            <div className="mt-3 h-20 animate-pulse rounded-lg bg-secondary/50 lg:h-12" aria-hidden="true" />
                        )}
                    </section>
                ) : null}

                {!showResumeCard ? (
                    <section aria-labelledby="browse-reading-title" aria-busy={activityPending} className="flex min-h-24 flex-col justify-between rounded-2xl border border-border bg-card/70 p-3 shadow-[0_10px_30px_rgba(0,0,0,0.15)] lg:min-h-48 lg:p-5 xl:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-2 lg:gap-4">
                            <h2 id="browse-reading-title" className="font-display text-base font-semibold text-foreground lg:text-lg">Your reading</h2>
                            <Link href="/profile" className="focus-ring touch-target-44 inline-flex shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
                                View progress <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                        </div>
                        {activityPending ? (
                            <div className="flex items-center gap-2 lg:mt-5" role="status" aria-label="Loading reading activity">
                                <span className="h-8 w-8 animate-pulse rounded bg-secondary/70 lg:h-9" aria-hidden="true" />
                                <span className="h-4 w-36 animate-pulse rounded bg-secondary/70 lg:w-40" aria-hidden="true" />
                            </div>
                        ) : activityError && !activityDays ? (
                            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground lg:mt-5 lg:gap-3" role="alert">
                                <span>Reading activity is unavailable.</span>
                                <button type="button" onClick={() => void refetchActivity()} className="focus-ring touch-target-44 rounded-sm font-medium text-foreground hover:underline">Retry</button>
                            </div>
                        ) : daysReadThisWeek > 0 ? (
                            <p className="flex items-baseline gap-2 text-foreground lg:mt-5">
                                <span className="font-display text-3xl font-semibold tabular-nums lg:text-4xl">
                                    {daysReadThisWeek}
                                </span>
                                <span className="text-sm leading-5 text-muted-foreground">
                                    reading {daysReadThisWeek === 1 ? "day" : "days"} this week
                                </span>
                            </p>
                        ) : <p className="text-sm text-muted-foreground lg:mt-5">No reading days yet this week</p>}
                        {activityError && activityDays ? (
                            <p className="mt-1 text-xs text-muted-foreground">Could not refresh activity. <button type="button" onClick={() => void refetchActivity()} className="focus-ring rounded-sm font-medium text-foreground hover:underline">Retry</button></p>
                    ) : null}
                    {progressError && resumeIds.length === 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground" role="alert">{recoveryMessage} {!rateLimited && <button type="button" onClick={retryHydration} className="focus-ring touch-target-44 relative z-10 rounded-sm font-medium text-foreground hover:underline">Retry</button>}</p>
                    ) : snapshotBuilding && resumeIds.length === 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground" role="status">Preparing your library…</p>
                    ) : null}
                </section>
                ) : null}
            </div>
        </div>
    );
}
