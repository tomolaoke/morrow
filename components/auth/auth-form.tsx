"use client";

/**
 * Shared sign-in / sign-up form.
 *
 * Email/password sign-up and sign-in are verified against a live Supabase
 * project: a real account was created, confirmed, signed in and out through
 * this exact form, and the resulting session round-tripped correctly (see
 * EngineerDiary.md). The Google branch is not — it needs a real Google OAuth
 * client, which nobody has configured yet.
 */

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/today";
  const oauthError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "password" | "google">(null);
  const [error, setError] = useState<string | null>(oauthError);
  const [checkEmail, setCheckEmail] = useState(false);

  const emailId = useId();
  const passwordId = useId();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Cloud accounts are not configured on this deployment.");
      return;
    }

    setBusy("password");
    setError(null);

    const { error: authError } =
      mode === "sign-in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
          });

    setBusy(null);

    if (authError) {
      setError(authError.message);
      return;
    }

    if (mode === "sign-up") {
      // Supabase's default flow requires email confirmation before a
      // session exists — nothing to redirect into yet.
      setCheckEmail(true);
      return;
    }

    router.push(next);
    router.refresh();
  }

  async function handleGoogle() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Cloud accounts are not configured on this deployment.");
      return;
    }

    setBusy("google");
    setError(null);

    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });

    if (authError) {
      setBusy(null);
      setError(authError.message);
    }
    // On success the browser navigates away to Google immediately; no
    // further local state update happens.
  }

  if (checkEmail) {
    return (
      <div className="rounded-lg border border-line bg-card p-5 text-sm leading-relaxed text-ink-soft">
        <p className="font-medium text-ink">Check your email</p>
        <p className="mt-1.5 text-ink-muted">
          We sent a confirmation link to {email}. Follow it to finish creating
          your account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <GoogleButton
        onClick={handleGoogle}
        loading={busy === "google"}
        disabled={busy === "password"}
      />

      <div className="flex items-center gap-3 text-xs text-ink-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={emailId} className="mb-1.5 block text-sm font-medium text-ink-soft">
            Email
          </label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div>
          <label
            htmlFor={passwordId}
            className="mb-1.5 block text-sm font-medium text-ink-soft"
          >
            Password
          </label>
          <input
            id={passwordId}
            type="password"
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        {error ? (
          <ErrorState
            title={mode === "sign-in" ? "Could not sign in" : "Could not create account"}
            what={error}
            dataStatus="Nothing was submitted elsewhere; your local workspace, if any, is untouched."
            next="Check your details and try again."
          />
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={busy === "password"}
          disabled={busy === "google"}
          className="w-full justify-center"
        >
          {mode === "sign-in" ? "Sign in" : "Create account"}
        </Button>
      </form>
    </div>
  );
}
