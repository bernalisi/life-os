import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { actors, apiTokens, type Actor, type Scope } from "@/db/schema";
import { newId } from "@/lib/ids";
import { OWNER_ID } from "./constants";

export interface Principal {
  actor: Actor;
  scopes: Set<Scope>;
  /** true for the owner using the web UI (all scopes) */
  isOwner: boolean;
}

export const hashToken = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** Creates a token for an actor. Returns the raw token: show it once, it is never stored. */
export async function createApiToken(db: Db, actorId: string, name: string, scopes: Scope[]) {
  const raw = `los_${randomBytes(24).toString("base64url")}`;
  const id = newId("tok");
  await db.insert(apiTokens).values({
    id,
    actorId,
    name,
    scopes,
    tokenHash: hashToken(raw),
    prefix: raw.slice(0, 8),
  });
  return { id, token: raw };
}

export async function revokeApiToken(db: Db, id: string) {
  await db.update(apiTokens).set({ revokedAt: new Date() }).where(eq(apiTokens.id, id));
}

/** Resolves `Authorization: Bearer los_...` to a principal, or null. */
export async function principalFromBearer(db: Db, header: string | null): Promise<Principal | null> {
  if (!header?.startsWith("Bearer ")) return null;
  const raw = header.slice(7).trim();
  if (!raw) return null;
  const rows = await db
    .select({ token: apiTokens, actor: actors })
    .from(apiTokens)
    .innerJoin(actors, eq(actors.id, apiTokens.actorId))
    .where(and(eq(apiTokens.tokenHash, hashToken(raw)), isNull(apiTokens.revokedAt)))
    .limit(1);
  const row = rows[0];
  if (!row || !row.actor.active) return null;
  // best-effort, don't block the request on it
  db.update(apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiTokens.id, row.token.id))
    .catch(() => {});
  // Owner tokens act as the owner (e.g. may close tickets); scopes still limit what they can touch.
  return { actor: row.actor, scopes: new Set(row.token.scopes), isOwner: row.actor.id === OWNER_ID };
}
