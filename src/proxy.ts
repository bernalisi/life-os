import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

/**
 * Optimistic auth gate for the web UI: no valid owner cookie -> /login.
 * API routes authenticate themselves with bearer tokens and are excluded here.
 * Server actions re-check the session (requireOwner) on every call.
 */
export async function proxy(req: NextRequest) {
  const token = req.cookies.get("los_session")?.value;
  if (token && process.env.SESSION_SECRET) {
    try {
      await jwtVerify(token, new TextEncoder().encode(process.env.SESSION_SECRET));
      return NextResponse.next();
    } catch {
      /* fall through */
    }
  }
  const url = new URL("/login", req.url);
  if (req.nextUrl.pathname !== "/") url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api/|login|_next/|favicon.ico|manifest.webmanifest).*)"],
};
