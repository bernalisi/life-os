import { createDb, migrateDb, type Db } from "@/db/client";
import { actors, SCOPES, type Actor, type AdapterType, type Scope } from "@/db/schema";
import { OWNER_ID } from "@/modules/core/constants";
import type { Principal } from "@/modules/core/tokens";

/** Fresh in-memory Postgres with migrations applied, the owner, and helpers to make agents. */
export async function testDb() {
  delete process.env.DATABASE_URL;
  const db: Db = await createDb();
  await migrateDb(db);
  const [owner] = await db.insert(actors).values({ id: OWNER_ID, kind: "human", handle: "me", name: "Me" }).returning();
  const ownerP: Principal = { actor: owner, scopes: new Set(SCOPES), isOwner: true };

  async function agent(handle: string, adapter: AdapterType | null = "mcp_inbox", scopes: Scope[] = [...SCOPES]) {
    const [a]: Actor[] = await db.insert(actors).values({ id: `act_${handle}`, kind: "agent", handle, name: handle, adapter }).returning();
    return { actor: a, scopes: new Set(scopes), isOwner: false } satisfies Principal;
  }
  return { db, owner: ownerP, agent };
}
