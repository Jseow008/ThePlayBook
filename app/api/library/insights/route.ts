import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { InsightSchema, SaveInsightSchema, sameSource } from "@/lib/ai-insights";
import { verifiedPassage } from "@/lib/server/reader-passage";
import { rateLimit } from "@/lib/server/rate-limit";
import type { Database } from "@/types/database";

const fields = "id,version,created_at,reply_key,source,question,answer,citations,personal_note";
const selection = z.object({
    id: z.guid().optional(), content: z.guid().optional(), segment: z.guid().optional(),
    offset: z.coerce.number().int().nonnegative().max(1000000).default(0),
    direction: z.enum(["oldest", "newest"]).default("newest"),
    kind: z.enum(["passage", "author", "notes", "library"]).optional(),
    view: z.enum(["count", "keys"]).optional(),
    start: z.string().regex(/^\d{1,10}$/).optional(),
    end: z.string().regex(/^\d{1,10}$/).optional(),
    q: z.string().max(160).optional(),
});
const edit = z.object({ id: z.guid(), note: z.string().max(2000), version: z.number().int().positive() }).strict();
const remove = z.object({ id: z.guid(), version: z.number().int().positive() }).strict();
const json = (body: unknown, status = 200) => NextResponse.json(body, {
    status, headers: { "Cache-Control": "private, no-store" },
});
const failure = (status = 503) => json({ error: "Could not access the saved reply." }, status);
const pageSize = 24;

async function handle(request: NextRequest) {
    try {
        const client = await createClient();
        const { data: { user }, error } = await client.auth.getUser();
        if (error || !user || user.id !== request.headers.get("x-insight-owner")) return failure(401);
        const db = client as unknown as SupabaseClient<Database>;
        const table = db.from("user_ai_insights");
        if (request.method === "GET") {
            const input = selection.safeParse(Object.fromEntries(request.nextUrl.searchParams));
            if (!input.success) return failure(400);
            const { id, content, segment, offset, direction, q } = input.data;
            const ascending = direction === "oldest";
            const { view, kind } = input.data;
            if (view === "keys") {
                if (kind !== "library" && kind !== "notes") return failure(400);
                const result = await table.select("id,reply_key").eq("user_id", user.id).eq("source->>kind", kind)
                    .order("created_at", { ascending: false }).limit(100).abortSignal(request.signal);
                if (result.error) return failure();
                return json({ data: [], count: 0, keys: result.data?.map(({ id, reply_key }) => ({ id, reply_key })) });
            }
            let query = table.select(fields, { count: "exact", head: view === "count" }).eq("user_id", user.id);
            if (content) query = query.eq("content_item_id", content);
            if (segment) query = query.eq("source->passage->>segmentId", segment);
            if (input.data.kind) query = query.eq("source->>kind", input.data.kind);
            if (input.data.start) query = query.eq("source->passage->>anchorStart", input.data.start);
            if (input.data.end) query = query.eq("source->passage->>anchorEnd", input.data.end);
            if (id) query = query.eq("id", id);
            if (q?.trim()) query = query.ilike("search_text", `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`);
            const result = await query.order("created_at", { ascending }).order("id", { ascending })
                .range(offset, offset + pageSize - 1).abortSignal(request.signal);
            if (result.error) return failure();
            if (view === "count") return json({ data: [], count: result.count ?? 0 });
            // An incompatible legacy row must not hide all the other saved replies.
            const rows = (result.data ?? []).flatMap(row => {
                const parsed = InsightSchema.safeParse(row);
                return parsed.success ? [parsed.data] : [];
            });
            return json({ data: rows, count: result.count ?? rows.length });
        }
        const limit = await rateLimit(request, { limit: 40, windowMs: 60000 });
        if (!limit.success) return failure(429);
        if (Number(request.headers.get("content-length")) > 512000) return failure(413);
        const raw = await request.json().catch(() => null);
        if (request.method === "POST") {
            const body = SaveInsightSchema.safeParse(raw);
            if (!body.success) return failure(400);
            const { source, reply_key } = body.data;
            const contentId = "contentId" in source ? source.contentId : null;
            if (contentId) {
                const item = await db.from("content_item").select("title,author").eq("id", contentId)
                    .eq("status", "verified").is("deleted_at", null).maybeSingle();
                if (item.error) return failure();
                if (!item.data || !("title" in source)) return failure(409);
                source.title = item.data.title;
                source.author = item.data.author ?? "";
                if (source.kind === "passage") {
                    const segment = await db.from("segment").select("markdown_body,title").eq("id", source.passage.segmentId)
                        .eq("item_id", contentId).is("deleted_at", null).maybeSingle();
                    if (segment.error) return failure();
                    if (!segment.data || !verifiedPassage(segment.data.markdown_body, source.passage)) return failure(409);
                    source.section = segment.data.title ?? "";
                }
            }
            const result = await table.insert({ ...body.data, content_item_id: contentId, user_id: user.id })
                .select(fields).single();
            if (result.error?.code === "23505") {
                // A retry or a second device must never overwrite a personal note.
                const prior = await table.select(fields).eq("user_id", user.id).eq("reply_key", reply_key).maybeSingle();
                const saved = InsightSchema.safeParse(prior.data);
                if (!saved.success || saved.data.answer !== body.data.answer || saved.data.question !== body.data.question
                    || !sameSource(saved.data.source, source)) return failure(409);
                return json({ data: saved.data, created: false });
            }
            if (result.error) return failure(result.error.code === "PT429" ? 429 : 503);
            return json({ data: InsightSchema.parse(result.data), created: true }, 201);
        }
        const body = (request.method === "PATCH" ? edit : remove).safeParse(raw);
        if (!body.success) return failure(400);
        const mutation = "note" in body.data && typeof body.data.note === "string" ? table.update({ personal_note: body.data.note.trim() }) : table.delete();
        const result = await mutation.eq("user_id", user.id).eq("id", body.data.id)
            .eq("version", body.data.version).select("id").maybeSingle();
        if (result.error) return failure();
        return result.data ? json({ data: result.data }) : failure(409);
    } catch { return failure(); }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
