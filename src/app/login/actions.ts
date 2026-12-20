"use server";

import { timingSafeEqual, createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { createSessionCookie, clearSessionCookie } from "@/modules/core/session";

const digest = (s: string) => createHash("sha256").update(s).digest();

export async function login(form: FormData) {
  const expected = process.env.OWNER_PASSWORD;
  const given = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/");
  if (!expected || !timingSafeEqual(digest(given), digest(expected))) {
    redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  await createSessionCookie();
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  await clearSessionCookie();
  redirect("/login");
}
