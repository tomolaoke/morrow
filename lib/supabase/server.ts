/**
 * Server-side Supabase clients.
 *
 * Two flavours:
 * - getSupabaseServerClient(): the anon key + the caller's session cookies.
 *   Reads/writes are still bound by RLS as the signed-in user — this is NOT
 *   an elevated-privilege client, just a server-context version of the
 *   browser one, for Server Components and Route Handlers.
 * - getSupabaseAdminClient(): the service role key, which bypasses RLS
 *   entirely. Used only where that is genuinely required (the account
 *   deletion flow needs to remove auth.users, which no user-scoped policy
 *   can do). Never imported by anything that runs in the browser.
 */

import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // middleware.ts is what actually refreshes the session cookie on
          // every request, so this is safe to ignore here.
        }
      },
    },
  });
}

/** True when GROQ_API_KEY-style server config exists for the cloud backend. */
export function isCloudConfiguredServer(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/**
 * Service-role client. Bypasses every RLS policy — treat every call site
 * using this as a place that needs its own manual authorization check,
 * because the database will no longer make that check for you.
 */
export function getSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
