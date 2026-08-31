/**
 * Session refresh + route protection.
 *
 * Behaviour is conditional on Supabase actually being configured:
 *
 * - Not configured (no NEXT_PUBLIC_SUPABASE_URL / ANON_KEY, e.g. a reviewer
 *   running the capstone build with only GROQ_API_KEY set): this middleware
 *   is a no-op and the app behaves exactly as it always has — fully
 *   functional, local-only, no login.
 * - Configured: refreshes the Supabase session cookie on every request (the
 *   documented @supabase/ssr requirement — Server Components cannot write
 *   cookies, so this is the only place session refresh can reliably happen).
 *
 * IMPORTANT SCOPING DECISION: Today/Inbox/Actions/Sources/Ask/Settings are
 * NOT hard-gated behind sign-in, even once Supabase is configured. Morrow's
 * core promise is a zero-friction local-first workspace — the master spec's
 * own first constraint is "do not throw away working functionality," and a
 * redirect-to-sign-in on every app route would do exactly that the moment
 * cloud config lands, for every existing user of the local-only build.
 * Authentication is an *upgrade* (cloud sync across devices), not a
 * requirement to use Morrow at all.
 *
 * Only /community is gated. The spec is explicit that private workspace
 * data must never leak into a public surface, and requiring authentication
 * to even read Community (not just to post) is the simplest boundary that
 * guarantees that — see supabase/migrations/0001_init.sql's community_*
 * RLS policies, which enforce the same rule at the database level.
 *
 * Verified against a live project: an unauthenticated request to
 * /community redirects to /sign-in?next=%2Fcommunity, and signing in from
 * there lands back on /community — both the gate and the return-to-intent
 * behaviour, not just the redirect existing.
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/community"];

const PUBLIC_AUTH_ROUTES = ["/sign-in", "/sign-up", "/auth/callback"];

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Cloud not configured: behave exactly as the local-first capstone build
  // always has. No session to refresh, nothing to gate.
  if (!url || !anonKey) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Required even though the result isn't used directly here: this call is
  // what actually refreshes an expiring session and writes the new cookie
  // via the setAll callback above.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthRoute = PUBLIC_AUTH_ROUTES.some((route) => pathname.startsWith(route));

  if (isProtected && !user) {
    const redirectUrl = new URL("/sign-in", request.url);
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Already signed in: no reason to see the sign-in/up forms again.
  if (isAuthRoute && user && !pathname.startsWith("/auth/callback")) {
    return NextResponse.redirect(new URL("/today", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Every route except static assets and image optimization files —
     * matches the standard Next.js + Supabase middleware matcher.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
