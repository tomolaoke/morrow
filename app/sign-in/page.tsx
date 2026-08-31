import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthShell
      title="Sign in to Morrow"
      subtitle="Your cloud workspace, from any device."
      footer={
        <>
          <p className="text-sm text-ink-muted">
            New to Morrow?{" "}
            <Link
              href="/sign-up"
              className="text-accent-soft underline underline-offset-2"
            >
              Create an account
            </Link>
          </p>
          <p className="text-xs text-ink-muted">
            Prefer not to sign in?{" "}
            <Link href="/today" className="text-ink-soft underline underline-offset-2">
              Continue locally
            </Link>{" "}
            — your workspace stays in this browser only.
          </p>
        </>
      }
    >
      {/* useSearchParams inside AuthForm needs a Suspense boundary in the
          App Router. */}
      <Suspense fallback={null}>
        <AuthForm mode="sign-in" />
      </Suspense>
    </AuthShell>
  );
}
