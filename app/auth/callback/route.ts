/**
 * OAuth callback.
 *
 * Google sign-in redirects here with a one-time `code`. This exchanges it
 * for a session (setting the auth cookies) and sends the user on to
 * wherever they were headed, or Today by default.
 *
 * Still UNVERIFIED — this is the one piece of auth not yet exercised, since
 * it needs a real Google OAuth client and nobody has configured one. Email/
 * password sign-in/sign-up (which does not use this route) is verified —
 * see auth-form.tsx and EngineerDiary.md.
 */

import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request): Promise<Response> {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/today";

  if (code) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  }

  const failureUrl = new URL("/sign-in", origin);
  failureUrl.searchParams.set(
    "error",
    "Sign-in did not complete. Try again, or use email and password.",
  );
  return NextResponse.redirect(failureUrl);
}
