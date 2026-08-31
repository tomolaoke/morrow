"use client";

/**
 * Account status, shown in Settings.
 *
 * Renders nothing when Supabase isn't configured — an unconfigured
 * deployment (e.g. a reviewer running the local-only capstone build) should
 * not see account UI for a capability that doesn't exist there.
 *
 * Verified against a live project in both states (signed in and signed
 * out) — this is also where a real getUser()-throws-when-signed-out bug
 * was caught, see the comment on loadUser() below.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { getSupabaseBrowserClient, isCloudConfigured } from "@/lib/supabase/client";

export function AccountStatus() {
  // When Supabase isn't configured there is nothing to check, so the state
  // is known synchronously -set once here rather than via an effect, which
  // would fire a same-tick setState with nothing to actually synchronize.
  const [user, setUser] = useState<User | null | undefined>(() =>
    isCloudConfigured() ? undefined : null,
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    // getSession() reads the local session and never throws when one is
    // absent. getUser() looks equivalent but re-verifies against the server
    // and throws AuthSessionMissingError when there is no session at all —
    // an uncaught throw here would leave `user` stuck at `undefined` forever
    // (found by actually signing out and reloading Settings, not by
    // inspection: the "Checking sign-in status…" state never resolved).
    async function loadUser() {
      const { data } = await supabase.auth.getSession();
      setUser(data.session?.user ?? null);
    }
    void loadUser();

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, session: Session | null) => {
        setUser(session?.user ?? null);
      },
    );

    return () => subscription.subscription.unsubscribe();
  }, []);

  if (!isCloudConfigured()) return null;

  return (
    <div className="space-y-3 rounded-lg border border-line bg-card p-5">
      <h2 className="text-sm font-medium text-ink">Account</h2>

      {user === undefined ? (
        <p className="text-sm text-ink-muted">Checking sign-in status…</p>
      ) : user ? (
        <>
          <p className="text-sm leading-relaxed text-ink-muted">
            Signed in as <span className="text-ink">{user.email}</span>. Your
            workspace syncs to this account.
          </p>
          <form action="/auth/sign-out" method="post">
            <Button type="submit" variant="ghost">
              Sign out
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-ink-muted">
            You&rsquo;re using Morrow locally. Sign in to sync your workspace
            across devices.
          </p>
          <div className="flex gap-2">
            <Link
              href="/sign-in"
              className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-active"
            >
              Create account
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
