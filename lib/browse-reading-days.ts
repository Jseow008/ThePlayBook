export type ActivityDay = {
    activity_date: string;
    duration_seconds: number;
};

export function browseReadingDaysKey(userId: string | null, date = new Date()) {
    const end = date.toISOString().slice(0, 10);
    const monday = new Date(`${end}T00:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    return ["browse-reading-days", userId, monday.toISOString().slice(0, 10), end] as const;
}
