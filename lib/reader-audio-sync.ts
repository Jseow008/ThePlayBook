type TimedSegmentLike = {
    id: string;
    order_index: number;
    start_time_sec: number | null;
    end_time_sec: number | null;
};

export function findSegmentIdForPlaybackTime(
    segments: TimedSegmentLike[],
    currentTimeSec: number
) {
    const timedSegments = segments
        .filter(
            (segment) =>
                typeof segment.start_time_sec === "number"
                && (
                    segment.end_time_sec === null
                    || typeof segment.end_time_sec === "number"
                )
        )
        .sort((a, b) => {
            if ((a.start_time_sec as number) !== (b.start_time_sec as number)) {
                return (a.start_time_sec as number) - (b.start_time_sec as number);
            }

            return a.order_index - b.order_index;
        });

    if (timedSegments.length === 0) {
        return null;
    }

    for (const segment of timedSegments) {
        const startTime = segment.start_time_sec as number;
        const endTime = segment.end_time_sec;

        if (typeof endTime === "number") {
            if (currentTimeSec >= startTime && currentTimeSec < endTime) {
                return segment.id;
            }
            continue;
        }

        if (currentTimeSec >= startTime) {
            return segment.id;
        }
    }

    return null;
}

export function findCompletedSegmentIdsForPlaybackTime(
    segments: TimedSegmentLike[],
    currentTimeSec: number,
    interval?: { from: number; continuousFrom: number; ended: boolean },
) {
    const from = interval?.from ?? 0;
    const start = interval?.continuousFrom ?? 0;
    // The narration generator stores rounded seconds. Only a real ending
    // can bridge the final fraction. Never infer omitted narration from a gap.
    const through = interval?.ended ? currentTimeSec + 0.5 : currentTimeSec;
    const entirelyUntimed = interval?.ended && start === 0 && segments.every(
        segment => segment.start_time_sec === null && segment.end_time_sec === null
    );
    return segments
        .filter(segment => {
            if (entirelyUntimed) return true;
            if (start > 0 && (segment.start_time_sec === null || segment.start_time_sec < start)) return false;
            if (segment.end_time_sec === null) {
                return interval?.ended && segment.start_time_sec !== null && segment.start_time_sec < currentTimeSec;
            }
            return from < segment.end_time_sec && through >= segment.end_time_sec;
        })
        .sort((a, b) => a.order_index - b.order_index)
        .map(segment => segment.id);
}
