export function summaryMinutes(seconds: number | null) {
  return seconds && Number.isFinite(seconds) && seconds > 0
    ? Math.max(1, Math.round(seconds / 60))
    : null;
}
