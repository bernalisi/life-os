import { NextResponse } from "next/server";
import { getDb } from "@/db";
import type { Db } from "@/db/client";
import { AppError } from "@/lib/errors";
import { principalFromBearer, type Principal } from "@/modules/core/tokens";

type Handler<C> = (req: Request, ctx: { db: Db; p: Principal; params: C }) => Promise<Response | unknown>;

/** Bearer-token authenticated JSON route. Domain errors map to HTTP status codes. */
export function withPrincipal<C = Record<string, string>>(handler: Handler<C>) {
  return async (req: Request, ctx: { params: Promise<C> }) => {
    try {
      const db = await getDb();
      const p = await principalFromBearer(db, req.headers.get("authorization"));
      if (!p) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "www-authenticate": "Bearer" } });
      }
      const out = await handler(req, { db, p, params: ctx?.params ? await ctx.params : ({} as C) });
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof AppError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "internal_error" }, { status: 500 });
    }
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new AppError("invalid JSON body");
  }
}
