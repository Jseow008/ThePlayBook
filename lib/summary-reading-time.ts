// Summary body only. Keep in sync with the database trigger and the audit SQL.
// Count whitespace-separated tokens in each section, then round the total once.
export const SUMMARY_WORDS_PER_MINUTE = 200;

type ReadingSection = { markdown_body?: string | null; deleted_at?: string | null };

export function summaryReadingSeconds(sections: readonly ReadingSection[] | null | undefined): number | null {
    let words = 0;
    for (const section of sections ?? []) {
        if (section.deleted_at == null) words += section.markdown_body?.match(/\S+/g)?.length ?? 0;
    }
    return words ? Math.ceil(words / SUMMARY_WORDS_PER_MINUTE) * 60 : null;
}
