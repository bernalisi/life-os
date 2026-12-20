import type { Db } from "@/db/client";
import { activity } from "@/db/schema";

export async function logActivity(
  db: Db,
  e: {
    actorId: string | null;
    entityType: "ticket" | "note" | "run" | "actor" | "project" | "token";
    entityId: string;
    action: string;
    data?: Record<string, unknown>;
  },
) {
  await db.insert(activity).values({ ...e, data: e.data ?? {} });
}
