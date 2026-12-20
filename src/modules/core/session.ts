import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, SCOPES } from "@/db/schema";
import type { Principal } from "./tokens";
import { OWNER_ID } from "./constants";

/**
 * Single-owner web login. The owner signs in with OWNER_PASSWORD and gets a signed,
 * http-only cookie. Agents never use this path: they use API tokens.
 */
export const SESSION_COOKIE = "los_session";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export async function createSessionCookie() {
  const jwt = await new SignJWT({ sub: OWNER_ID })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.sub === OWNER_ID;
  } catch {
    return false;
  }
}

/** The owner principal for server components / server actions. Throws if not signed in. */
export async function requireOwner(): Promise<Principal> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) throw new Error("Not signed in");
  const db = await getDb();
  const [actor] = await db.select().from(actors).where(eq(actors.id, OWNER_ID));
  if (!actor) throw new Error("Owner actor missing: run `pnpm db:seed`");
  return { actor, scopes: new Set(SCOPES), isOwner: true };
}
