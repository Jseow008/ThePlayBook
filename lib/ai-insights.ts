import { z } from "zod";
import { CitationLinkSchema } from "./evidence-citation";
import { PersonalEvidenceScopeSchema } from "./personal-evidence";

const passage = z.object({
    segmentId: z.guid(), anchorStart: z.number().int().nonnegative(), anchorEnd: z.number().int().positive(),
    text: z.string().min(1).max(12000),
}).strict().refine(p => p.anchorEnd - p.anchorStart === p.text.length && !!p.text.trim());
const reader = { contentId: z.guid(), title: z.string().min(1).max(500), author: z.string().max(300) };
export const InsightSourceSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("passage"), ...reader, passage, section: z.string().max(500).optional() }).strict(),
    z.object({ kind: z.literal("author"), ...reader }).strict(),
    z.object({ kind: z.literal("library") }).strict(),
    z.object({ kind: z.literal("notes"), scope: PersonalEvidenceScopeSchema, summary: z.string().max(300) }).strict(),
]);
export type InsightSource = z.infer<typeof InsightSourceSchema>;
export const SaveInsightSchema = z.object({
    reply_key: z.string().min(1).max(320),
    source: InsightSourceSchema,
    question: z.string().min(1).max(20000).refine(t => !!t.trim()),
    answer: z.string().min(1).max(40000).refine(t => !!t.trim()),
    citations: z.array(CitationLinkSchema).max(8),
}).strict();
export const InsightSchema = SaveInsightSchema.extend({
    id: z.guid(), version: z.number().int().positive(), created_at: z.string().datetime({ offset: true }), personal_note: z.string().max(2000),
});
export type Insight = z.infer<typeof InsightSchema>;
export type SaveInsight = z.infer<typeof SaveInsightSchema>;
export const insightTitle = (s: InsightSource) => s.kind === "library" ? "Ask My Library"
    : s.kind === "notes" ? "Ask These Notes" : s.title;
export function sameSource(a: InsightSource, b: InsightSource) {
    if (a.kind === "author" && b.kind === "author") return a.contentId === b.contentId;
    if (a.kind === "passage" && b.kind === "passage") return a.contentId === b.contentId
        && a.passage.segmentId === b.passage.segmentId && a.passage.anchorStart === b.passage.anchorStart
        && a.passage.anchorEnd === b.passage.anchorEnd && a.passage.text === b.passage.text;
    if (a.kind === "notes" && b.kind === "notes") return JSON.stringify(a.scope) === JSON.stringify(b.scope);
    return a.kind === "library" && b.kind === "library";
}
