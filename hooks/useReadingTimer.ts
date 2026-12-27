"use client";

import { useEffect, useState } from "react";
import type { StorageScope } from "@/lib/local-user-storage";
import { useQueryClient } from "@tanstack/react-query";
import { browseReadingDaysKey, type ActivityDay } from "@/lib/browse-reading-days";
import { retryAfterMs } from "@/lib/retry-after";
import { forgetRejectedSession, getAnonymousActivitySession } from "@/lib/anonymous-activity-session";

const HEARTBEAT_BATCH_SECONDS = 60;

/**
 * Hook to track reading time and send heartbeats to the server.
 * Tracks time only when the window is focused and user is "active" (optional).
 */
export function useReadingTimer(contentId?: string, scope: StorageScope = "guest") {
    const queryClient = useQueryClient();
    const [secondsRead, setSecondsRead] = useState(0);
    useEffect(() => {
        setSecondsRead(0);
        if (!contentId) return;

        // Old requests can finish after navigation or sign-in. Each effect
        // owns its counters, including the final flush during cleanup.
        const ownerId = scope === "guest" ? null : scope.slice("user:".length);
        let interval: ReturnType<typeof setInterval> | null = null;
        let pendingSeconds = 0;
        let trackingEnabled = true;
        let heartbeatInFlight = false;
        let nextAttempt = 0;
        let failures = 0;
        let refreshedToken = false;

        // A failed session request or explicit rejection did not increment time.
        // A lost response to the additive log POST might have. Never replay it.
        const defer = (unwritten: number, response?: Response) => {
            failures += 1;
            const backoff = failures >= 3 ? 300_000 : 15_000 * failures;
            const wait = response ? retryAfterMs(response) ?? (response.status === 429 ? 60_000 : 0) : 0;
            nextAttempt = Date.now() + Math.max(backoff, wait);
            pendingSeconds = Math.min(14_400, pendingSeconds + unwritten);
        };

        const startTimer = () => {
            if (interval) return;

            interval = setInterval(() => {
                if (document.visibilityState === 'visible') {
                    setSecondsRead(prev => prev + 1);
                    pendingSeconds = Math.min(14_400, pendingSeconds + 1);

                    if (pendingSeconds >= HEARTBEAT_BATCH_SECONDS) {
                        void sendHeartbeat();
                    }
                }
            }, 1000);
        };

        const stopTimer = () => {
            if (interval) {
                clearInterval(interval);
                interval = null;
            }
        };

        const sendHeartbeat = async (flushShortSession = false) => {
            if (!trackingEnabled || heartbeatInFlight || Date.now() < nextAttempt || navigator.onLine === false) return;

            const toSend = pendingSeconds;

            if (toSend === 0) return;

            if (toSend < HEARTBEAT_BATCH_SECONDS && !flushShortSession) {
                return;
            }

            heartbeatInFlight = true;
            pendingSeconds = 0;
            let sent = false;
            try {
                const anonymousSession = ownerId ? null : await getAnonymousActivitySession();
                if (anonymousSession instanceof Response) {
                    if (anonymousSession.status === 429 || anonymousSession.status === 408 || anonymousSession.status >= 500) {
                        defer(toSend, anonymousSession);
                    } else trackingEnabled = false;
                    return;
                }
                const visitorId = anonymousSession?.visitorId;
                const payload: {
                    expected_user_id: string | null;
                    duration_seconds: number;
                    content_id: string;
                    visitor_id?: string;
                    visitor_token?: string;
                } = {
                    expected_user_id: ownerId,
                    duration_seconds: toSend,
                    content_id: contentId,
                };

                if (visitorId) {
                    payload.visitor_id = visitorId;
                }

                if (anonymousSession?.visitorToken) {
                    payload.visitor_token = anonymousSession.visitorToken;
                }

                sent = true;
                const response = await fetch('/api/activity/log', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    keepalive: true, // Ensure request survives page unload
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    if (response.status === 403 && anonymousSession) {
                        const failure = await response.json().catch(() => null);
                        if (failure?.error?.code === "FORBIDDEN" && failure.error.message === "Invalid anonymous activity session") {
                            forgetRejectedSession(anonymousSession.visitorToken);
                            if (!refreshedToken) {
                                refreshedToken = true;
                                defer(toSend, response);
                                return;
                            }
                        }
                    }
                    if (response.status === 429) {
                        defer(toSend, response);
                    } else if (response.status >= 500 || response.status === 408) {
                        defer(0, response);
                        console.error("Reading activity receipt unavailable", response.status);
                    } else trackingEnabled = false;
                    return;
                }

                failures = 0;
                refreshedToken = false;
                const receipt = await response.json().catch(() => null) as {
                    user_id?: unknown;
                    activity_date?: unknown;
                } | null;
                if (ownerId && receipt?.user_id === ownerId && typeof receipt.activity_date === "string") {
                    const activityDate = new Date(`${receipt.activity_date}T00:00:00Z`);
                    if (!Number.isFinite(activityDate.getTime())) return;

                    const queryKey = browseReadingDaysKey(receipt.user_id, activityDate);
                    const filters = { queryKey, exact: true };
                    const query = queryClient.getQueryState<ActivityDay[]>(queryKey);
                    if (query && !query.data?.some(day => day.activity_date === receipt.activity_date && day.duration_seconds > 0)) {
                        // A history request started before the write can still return the old count.
                        void queryClient.cancelQueries(filters).then(() => queryClient.invalidateQueries(filters));
                    }
                }
            } catch {
                defer(sent ? 0 : toSend);
                console.error("Reading activity receipt unavailable");
            } finally {
                heartbeatInFlight = false;
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                startTimer();
            } else {
                stopTimer();
                void sendHeartbeat();
            }
        };

        const flushSession = () => {
            stopTimer();
            void sendHeartbeat(true);
        };

        startTimer();

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pageshow', startTimer);
        window.addEventListener('pagehide', flushSession);
        window.addEventListener('beforeunload', flushSession);

        return () => {
            stopTimer();
            flushSession();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pageshow', startTimer);
            window.removeEventListener('pagehide', flushSession);
            window.removeEventListener('beforeunload', flushSession);
        };
    }, [contentId, scope, queryClient]);

    return { secondsRead, formattedTime: formatTime(secondsRead) };
}

/**
 * Helper to format seconds into MM:SS or HH:MM:SS
 */
function formatTime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    return `${minutes}:${secs.toString().padStart(2, '0')}`;
}
