import type { Scope } from "@/db/schema";
import { forbidden } from "@/lib/errors";
import type { Principal } from "./tokens";

export function requireScope(p: Principal, scope: Scope) {
  if (!p.scopes.has(scope)) throw forbidden(`missing scope ${scope}`);
}
