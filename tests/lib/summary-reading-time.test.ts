import { describe, expect, it } from "vitest";
import { summaryReadingSeconds } from "@/lib/summary-reading-time";

describe("summary reading time", () => {
    it.each([[1, 60], [200, 60], [201, 120], [400, 120], [401, 180],
        [1059, 360], [727, 240], [938, 300]])("maps %i words to %i seconds", (words, seconds) => {
        expect(summaryReadingSeconds([{ markdown_body: "word ".repeat(words) }])).toBe(seconds);
    });

    it("rounds once across live sections, including Unicode whitespace", () => {
        const sections = [
            { title: "ignored", markdown_body: "word ".repeat(196), end_time_sec: 5000 },
            { markdown_body: "a\u00a0b\u2028c\ufeffd" },
            { markdown_body: "hidden", deleted_at: "2026-12-16" },
        ];
        expect(summaryReadingSeconds(sections)).toBe(60);
        expect(summaryReadingSeconds([...sections, { markdown_body: "one" }])).toBe(120);
    });

    it("clears estimates when there is no readable body", () => {
        for (const input of [undefined, null, [], [{ markdown_body: " \t\n " }, { markdown_body: null }]]) {
            expect(summaryReadingSeconds(input)).toBeNull();
        }
    });
});
