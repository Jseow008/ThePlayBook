import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("limits only the existing scoped catalog RPC without changing its grants or ranking", () => {
    const sql = (name: string) => readFileSync("supabase/migrations/" + name + ".sql", "utf8")
        .replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
    const existing = sql("20261120010000_catalog_search_scope");
    const signature = existing.match(/GRANT EXECUTE ON FUNCTION (public\.search_catalog_scoped\([^)]+\)) TO service_role;/)?.[1];
    expect(signature).toBeTruthy();
    expect(sql("20261213023000_bound_catalog_search").replace("( ", "(").replace(" )", ")")).toBe(
        `ALTER FUNCTION ${signature} SET statement_timeout = '3s'; NOTIFY pgrst, 'reload schema';`,
    );
});
