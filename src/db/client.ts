import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * DATABASE_URL set  -> real Postgres (Supabase, Cloud SQL, Neon, local docker).
 * DATABASE_URL unset -> embedded Postgres (PGlite) stored in ./.data, zero setup for local dev.
 */
export async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false keeps us compatible with transaction poolers (Supabase/pgbouncer).
    const sql = postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX ?? 5) });
    return drizzle(sql, { schema }) as unknown as Db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
  if (!dir.startsWith("memory://")) {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
  }
  const client = new PGlite(dir);
  return drizzle(client, { schema }) as unknown as Db;
}

export async function migrateDb(db: Db) {
  const folder = { migrationsFolder: "./drizzle" };
  if (process.env.DATABASE_URL) {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, folder);
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, folder);
  }
}
