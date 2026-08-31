import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your Morrow account"
      subtitle="Sync your workspace across devices. Still free — no card required."
      footer={
        <>
          <p className="text-sm text-ink-muted">
            Already have an account?{" "}
            <Link
              href="/sign-in"
              className="text-accent-soft underline underline-offset-2"
            >
              Sign in
            </Link>
          </p>
          <p className="text-xs text-ink-muted">
            Prefer not to sign up?{" "}
            <Link href="/today" className="text-ink-soft underline underline-offset-2">
              Continue locally
            </Link>{" "}
            — your workspace stays in this browser only.
          </p>
        </>
      }
    >
      <Suspense fallback={null}>
        <AuthForm mode="sign-up" />
      </Suspense>
    </AuthShell>
  );
}
