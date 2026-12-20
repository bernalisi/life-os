import "server-only";
import { createDb, type Db } from "./client";

const g = globalThis as unknown as { __lifeOsDb?: Promise<Db> };

/** Lazily-created singleton (survives Next.js dev hot reloads). */
export function getDb(): Promise<Db> {
  if (!g.__lifeOsDb) g.__lifeOsDb = createDb();
  return g.__lifeOsDb;
}
