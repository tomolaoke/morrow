import { cn } from "@/lib/utils/cn";

/**
 * Morrow mark.
 *
 * An arc rising into a point: information resolving into a single next thing
 * to do. Deliberately geometric and unglowing — the spec calls for serious
 * software, not an AI-branded orb.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-6", className)}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 19.5c0-8 4-14 8.5-14s8.5 6 8.5 14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M8 19.5c0-5.2 1.8-9 4-9s4 3.8 4 9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="12" cy="6.2" r="1.7" fill="currentColor" />
    </svg>
  );
}

/**
 * Mark plus name.
 *
 * The "| Flyrank AI" attribution is part of the wordmark itself rather than
 * something each surface appends, so it cannot drift out of sync between the
 * landing page, the auth pages and the three places the app shell renders it.
 * It is set one step down in weight and colour: present everywhere the logo
 * is, without competing with the product name.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <Logo className="size-6 shrink-0 text-accent-soft" />
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-[15px] font-semibold tracking-tight text-ink">
          Morrow
        </span>
        <span className="text-[13px] font-medium tracking-tight text-ink-muted">
          | Flyrank AI
        </span>
      </span>
    </span>
  );
}
