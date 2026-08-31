import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/ui/logo";

/**
 * Shared framing for the sign-in and sign-up pages.
 *
 * Carries the landing page's bento language onto the auth surfaces: the same
 * fixed dark canvas, the same pastel accent card, the same rounded-3xl
 * geometry — so signing in does not feel like leaving the product.
 *
 * `data-theme="dark"` is pinned for the same reason it is on the landing
 * page, and it has a second benefit here: the form inside is styled entirely
 * with theme tokens, so it resolves to its dark treatment without needing a
 * single auth-specific class.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div
      data-theme="dark"
      className="flex min-h-dvh flex-col bg-bento-bg px-5 py-6 text-white sm:px-8"
    >
      <header className="flex h-14 shrink-0 items-center">
        <Link href="/" className="flex items-center">
          <Wordmark />
        </Link>
      </header>

      <div className="flex flex-1 items-center justify-center py-8">
        <div className="grid w-full max-w-4xl items-stretch gap-5 lg:grid-cols-2">
          {/* The value proposition, in the landing page's own vocabulary.
              Hidden below `lg`, where it would push the form off the fold. */}
          <aside className="hidden flex-col justify-between rounded-3xl bg-bento-lime p-7 text-bento-ink lg:flex">
            <span className="inline-flex w-fit rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-bento-ink/70">
              Why an account
            </span>

            <p className="text-2xl leading-snug font-medium text-balance">
              Your workspace, on every device you use.
            </p>

            <ul className="space-y-2.5 text-[13px] font-medium">
              {[
                "Morrow works with no account at all",
                "Signing in is only for syncing across devices",
                "Your documents stay yours either way",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <svg
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                    className="mt-0.5 size-3.5 shrink-0 opacity-70"
                  >
                    <path
                      d="M3 8h10M9 4l4 4-4 4"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </svg>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </aside>

          {/* Caught by a real Lighthouse run, not code review: these pages had
              no landmark at all, since there is no app shell to provide one
              outside the authenticated routes. */}
          <main className="w-full">
            <div className="rounded-3xl border border-white/10 bg-surface p-6 sm:p-8">
              <h1 className="text-center text-xl font-semibold tracking-tight text-ink">
                {title}
              </h1>
              <p className="mt-2 text-center text-sm text-ink-muted">
                {subtitle}
              </p>

              <div className="mt-8">{children}</div>
            </div>

            <div className="mt-6 space-y-2 text-center">{footer}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
