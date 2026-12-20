import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { testDb } from "@/test/db";

/**
 * Supabase publishes every table in `public` through its Data API, reachable with the public
 * (publishable) key. RLS with no policies blocks that API; the app connects as the table owner,
 * which bypasses RLS. New tables must call `.enableRLS()` in src/db/schema.ts.
 */
describe("row level security", () => {
  it("is enabled on every table in the public schema", async () => {
    const t = await testDb();
    const rows = (await t.db.execute(
      sql`select c.relname as name, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`,
    )) as unknown as { rows?: { name: string; rls: boolean }[] } | { name: string; rls: boolean }[];
    const list = Array.isArray(rows) ? rows : (rows.rows ?? []);
    expect(list.length).toBeGreaterThan(0);
    expect(list.filter((r) => !r.rls).map((r) => r.name)).toEqual([]);
  });
});
