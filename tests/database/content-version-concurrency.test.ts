import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { describe, expect, it } from "vitest";
const url = process.env.CONTENT_CONTINUITY_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite("edition admission on an explicitly disposable database", () => {
    it("returns the locked revision, permits the next save and rejects stale editors without losing timing changes", async () => {
        const host = new URL(url!).hostname;
        if (!["localhost", "127.0.0.1", "[::1]"].includes(host) && process.env.CONTENT_CONTINUITY_DISPOSABLE !== "1") {
            throw new Error("Explicit disposable database required");
        }
        const db = new Client({ connectionString: url });
        const id = randomUUID();
        await db.connect();
        try {
            await db.query("SELECT set_config('request.jwt.claim.role','service_role',false)");
            await db.query("INSERT INTO public.content_item(id,title,type,status,audio_url) VALUES($1,'Two editors','article','draft','https://example.invalid/old.mp3')", [id]);
            await db.query("INSERT INTO public.segment(item_id,order_index,markdown_body,start_time_sec,end_time_sec) VALUES($1,0,'First passage',2,10)", [id]);
            const stamp = async () => (await db.query("SELECT updated_at::text AS stamp FROM public.content_item WHERE id=$1", [id])).rows[0].stamp;
            const save = async (base: string, patch: Record<string,string>) =>
                (await db.query("SELECT public.admin_save_content_revision($1,$2,NULL,NULL,$3) AS receipt", [id, patch, base])).rows[0].receipt;
            const before = await stamp();
            const first = await save(before, { title: "First save" });
            expect(first.content_id).toBe(id);
            expect(typeof first.updated_at).toBe("string");
            const next = await save(first.updated_at, { title: "Second save", audio_url: "https://example.invalid/new.mp3" });
            expect(next.updated_at).not.toBe(first.updated_at);
            await expect(save(first.updated_at, { title: "Stale edit" })).rejects.toMatchObject({ code: "PT409" });
            const state = await db.query(`SELECT c.title, c.audio_url, c.updated_at = $2::timestamptz AS exact_stamp,
                s.start_time_sec, s.end_time_sec FROM public.content_item c JOIN public.segment s ON c.id=s.item_id WHERE c.id=$1`, [id, next.updated_at]);
            expect(state.rows).toEqual([{ title: "Second save", audio_url: "https://example.invalid/new.mp3",
                exact_stamp: true, start_time_sec: null, end_time_sec: null }]);
        } finally {
            try { await db.query("DELETE FROM public.content_item WHERE id=$1", [id]); }
            finally { await db.end(); }
        }
    });

    it("keeps unrelated saves independent and bounds contention on either replacement ID", async () => {
        const parsed = new URL(url!);
        if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname) && process.env.CONTENT_CONTINUITY_DISPOSABLE !== "1") {
            throw new Error("Explicit disposable database required");
        }
        const db = new Client({ connectionString: url });
        const holder = new Client({ connectionString: url });
        const [heldId, otherId] = [randomUUID(), randomUUID()];
        await db.connect();
        async function saveWithDeadline(sql: string, args: string[]) {
            await db.query("BEGIN");
            try {
                await db.query("SET LOCAL statement_timeout = '5s'");
                await db.query("SELECT set_config('request.jwt.claim.role', 'service_role', true)");
                const result = await db.query(sql, args);
                await db.query("COMMIT");
                return result;
            } catch (error) {
                await db.query("ROLLBACK");
                throw error;
            }
        }
        try {
            await holder.connect();
            await db.query(`
                INSERT INTO public.content_item(id, title, type, status)
                VALUES ($1, 'Synthetic locked revision', 'article', 'draft'),
                       ($2, 'Synthetic independent revision', 'article', 'draft')
            `, [heldId, otherId]);
            await holder.query("BEGIN");
            await holder.query("SELECT set_config('request.jwt.claim.role', 'service_role', true)");
            await holder.query(
                "SELECT public.admin_save_content_revision($1, '{\"title\":\"Held revision\"}')",
                [heldId],
            );

            const saved = await saveWithDeadline(
                "SELECT public.admin_save_content_revision($1, '{\"title\":\"Independent revision\"}') AS receipt",
                [otherId],
            );
            expect(saved.rows[0].receipt).toMatchObject({ content_id: otherId, created_version: false });
            const conflict = { code: "40001", message: "Another revision is in progress; reload and try again" };
            await expect(saveWithDeadline("SELECT public.admin_save_content_revision($1)", [heldId]))
                .rejects.toMatchObject({ ...conflict, code: "PT409" });
            await expect(saveWithDeadline("SELECT public.admin_create_content_version($1, now())", [heldId]))
                .rejects.toMatchObject(conflict);
            await expect(saveWithDeadline("SELECT public.admin_replace_content($1, $2, now(), now())", [otherId, heldId]))
                .rejects.toMatchObject(conflict);

            await holder.query("COMMIT");
            const stored = await db.query("SELECT title FROM public.content_item WHERE id = ANY($1::uuid[]) ORDER BY title", [[heldId, otherId]]);
            expect(stored.rows.map(row => row.title)).toEqual(["Held revision", "Independent revision"]);
        } finally {
            await holder.end();
            try {
                await db.query("DELETE FROM public.content_item WHERE id = ANY($1::uuid[])", [[heldId, otherId]]);
            } finally {
                await db.end();
            }
        }
    }, 15_000);

    it("serializes simultaneous creates and publishes into one draft and one replacement", async () => {
        const parsed = new URL(url!);
        if (!["localhost","127.0.0.1","[::1]"].includes(parsed.hostname) && process.env.CONTENT_CONTINUITY_DISPOSABLE !== "1") throw new Error("Explicit disposable database required");
        const db = new Client({connectionString:url}); await db.connect();
        const userId = randomUUID();
        const old = randomUUID(); let draft: string | undefined;
        async function call(sql: string,args: unknown[]) {
            const worker = new Client({connectionString:url}); await worker.connect();
            try {
                await worker.query("BEGIN"); await worker.query("SELECT set_config('request.jwt.claim.role','service_role',true)");
                const result = await worker.query(sql,args); await worker.query("COMMIT"); return result.rows[0];
            } finally { await worker.end(); }
        }
        async function stamp(id: string) { return (await db.query("SELECT updated_at::text FROM public.content_item WHERE id=$1",[id])).rows[0].updated_at; }
        try {
            await db.query(`INSERT INTO public.content_item(id,title,type,status,category,cover_image_url,quick_mode_json)
                VALUES ($1,'Concurrent synthetic edition','book','verified','Business','https://example.invalid/cover.png',$2)`,[old,{hook:"Synthetic",big_idea:"Synthetic",key_takeaways:["Synthetic"]}]);
            await db.query("INSERT INTO public.segment(item_id,order_index,markdown_body) VALUES ($1,0,'Synthetic original')",[old]);
            await db.query("INSERT INTO auth.users(id,email,raw_app_meta_data,raw_user_meta_data) VALUES($1,$2,'{}','{}')",[userId,`${userId}@example.invalid`]);
            await db.query("INSERT INTO public.user_reflections(user_id,content_item_id,prompt,reflection_text,content_revision) SELECT $1,$2,'Prompt','Synthetic note',reading_revision FROM public.content_item WHERE id=$2",[userId,old]);
            const originalTime = await stamp(old);
            const copies = await Promise.all([call("SELECT public.admin_create_content_version($1,$2) AS id",[old,originalTime]),call("SELECT public.admin_create_content_version($1,$2) AS id",[old,originalTime])]);
            draft = copies[0].id; expect(copies[1].id).toBe(draft);
            // A child-only save in a later transaction invalidates a held review.
            const held = await stamp(draft!);
            const section = (await db.query("SELECT id FROM public.segment WHERE item_id=$1",[draft])).rows[0].id;
            await call("SELECT public.admin_update_content_graph($1,'{}',$2,NULL)",[draft,JSON.stringify([{id:section,order_index:0,title:"Rewritten",markdown_body:"Updated synthetic passage"}])]);
            await expect(call("SELECT public.admin_replace_content($1,$2,$3,$4)",[old,draft,originalTime,held])).rejects.toMatchObject({code:"40001"});
            const nextTime = await stamp(draft!);
            const published = await Promise.all([call("SELECT public.admin_replace_content($1,$2,$3,$4) AS receipt",[old,draft,originalTime,nextTime]),call("SELECT public.admin_replace_content($1,$2,$3,$4) AS receipt",[old,draft,originalTime,nextTime])]);
            expect(published.map(r=>r.receipt.already_replaced).sort()).toEqual([false,true]);
            expect((await db.query("SELECT count(*)::int AS n FROM public.content_replacement WHERE source_id=$1",[old])).rows[0].n).toBe(1);
            expect((await db.query("SELECT count(*)::int AS n FROM public.content_item WHERE id=ANY($1::uuid[]) AND status='verified' AND deleted_at IS NULL",[[old,draft]])).rows[0].n).toBe(1);
        } finally {
            // Remove only this test's synthetic records, after clearing the link.
            await db.query("DELETE FROM auth.users WHERE id=$1",[userId]);
            await db.query("DELETE FROM public.content_replacement WHERE source_id=$1",[old]);
            await db.query("DELETE FROM public.content_item WHERE update_source_id=$1",[old]);
            await db.query("DELETE FROM public.content_item WHERE id=$1",[old]);
            await db.end();
        }
    });
});
