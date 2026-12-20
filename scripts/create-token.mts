/** pnpm token <actor-handle> [scope,scope]  -> prints a new API token for that actor. */
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { actors, SCOPES, type Scope } from "../src/db/schema";
import { createApiToken } from "../src/modules/core/tokens";

const [handle, scopeArg] = process.argv.slice(2);
if (!handle) {
  console.error("usage: pnpm token <actor-handle> [tasks:read,tasks:write,...]");
  process.exit(1);
}
const db = await createDb();
const [actor] = await db.select().from(actors).where(eq(actors.handle, handle));
if (!actor) {
  console.error(`no actor @${handle}`);
  process.exit(1);
}
const scopes = (scopeArg ? scopeArg.split(",") : ["tasks:read", "tasks:write", "notes:read", "notes:write"]) as Scope[];
const bad = scopes.filter((s) => !(SCOPES as readonly string[]).includes(s));
if (bad.length) {
  console.error(`unknown scopes: ${bad.join(", ")}`);
  process.exit(1);
}
const { token } = await createApiToken(db, actor.id, `cli ${new Date().toISOString().slice(0, 10)}`, scopes);
console.log(`Token for @${handle} (${scopes.join(", ")}), shown once:\n  ${token}`);
process.exit(0);
