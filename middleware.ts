import { NextRequest, NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import { sessionOptions, type SessionData } from "@/lib/auth/session";

export const config = {
  matcher: [
    /*
     * Protect everything except:
     * - /login (public login page)
     * - /api/auth/* and /api/cron/* (handle their own auth: session cookie
     *   and CRON_SECRET bearer token respectively)
     * - Next.js internals and static files
     */
    "/((?!_next/static|_next/image|favicon.ico|login|api/auth|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|xml)$).*)",
  ],
};

export default async function middleware(request: NextRequest) {
  const response = NextResponse.next();

  const session = await getIronSession<SessionData>(request, response, sessionOptions);

  if (session.isLoggedIn) {
    return response;
  }

  if (request.nextUrl.pathname.startsWith("/api")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}
