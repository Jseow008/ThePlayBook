"use client";

import { useEffect, useState } from "react";
import type { StorageScope } from "@/lib/local-user-storage";
import { useQueryClient } from "@tanstack/react-query";
import { browseReadingDaysKey, type ActivityDay } from "@/lib/browse-reading-days";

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

        const startTimer = () => {
            if (interval) return;

            interval = setInterval(() => {
                if (document.visibilityState === 'visible') {
                    setSecondsRead(prev => prev + 1);
                    pendingSeconds += 1;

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
            if (!trackingEnabled || heartbeatInFlight) return;

            const toSend = pendingSeconds;

            if (toSend === 0) return;

            if (toSend < HEARTBEAT_BATCH_SECONDS && !flushShortSession) {
                return;
            }

            heartbeatInFlight = true;
            pendingSeconds = 0;
            try {
                const anonymousSession = ownerId ? null : await getAnonymousActivitySession();
                if (anonymousSession instanceof Response) {
                    trackingEnabled = false;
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

                const response = await fetch('/api/activity/log', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    keepalive: true, // Ensure request survives page unload
                    body: JSON.stringify(payload)
                });

                if (response.status === 403 && anonymousSession) forgetRejectedSession(anonymousSession.visitorToken);
                if ([401, 403, 409].includes(response.status)) {
                    trackingEnabled = false;
                    return;
                }

                if (!response.ok) {
                    throw new Error(`Failed to log activity (${response.status})`);
                }

                const receipt = await response.json().catch(() => null) as {
                    user_id?: unknown;
                    activity_date?: unknown;
                } | null;
                if (typeof receipt?.user_id === "string" && typeof receipt.activity_date === "string") {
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
            } catch (error) {
                console.error("Failed to send reading heartbeat", error);
                pendingSeconds += toSend;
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
        window.addEventListener('pagehide', flushSession);
        window.addEventListener('beforeunload', flushSession);

        return () => {
            stopTimer();
            flushSession();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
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
