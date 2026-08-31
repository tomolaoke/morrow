"use client";

/**
 * Browser Supabase client.
 *
 * Uses only the anon key, which is safe to ship to the browser by design —
 * every table it can touch is protected by the RLS policies in
 * supabase/migrations/0001_init.sql, so this client can only ever read or
 * write the signed-in user's own rows.
 */

import { createBrowserClient } from "@supabase/ssr";

let client: ReturnType<typeof createBrowserClient> | null = null;

/**
 * Returns null when Supabase is not configured, so callers can fall back to
 * the local-only IndexedDB path rather than crashing. Mirrors the existing
 * "AI not configured" pattern (lib/ai/config.ts) — an unconfigured optional
 * dependency is a state to handle, not an error to throw.
 */
export function getSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  client ??= createBrowserClient(url, anonKey);
  return client;
}

export function isCloudConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
