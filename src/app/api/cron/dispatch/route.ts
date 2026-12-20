import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { sweep } from "@/dispatch/runner";

/**
 * Dispatch sweeper. Schedule every 5 minutes:
 *  - Vercel: vercel.json "crons" (sends Authorization: Bearer $CRON_SECRET)
 *  - Cloud Run: Cloud Scheduler -> GET /api/cron/dispatch with the same header
 */
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await sweep(await getDb()));
}
