"use client";

import { GoogleIcon } from "./google-icon";

/**
 * "Continue with Google" button, styled to Google's own published guidance
 * for third-party sign-in buttons rather than invented from scratch: the
 * real four-colour mark, a neutral (light) surface regardless of the host
 * app's theme, and standard button text — not a generic bordered button with
 * an arbitrary icon standing in for it.
 *
 * The neutral surface is deliberate even on Morrow's dark theme: Google's
 * identity guidelines ask for the mark and button to stay recognisable
 * as *Google's*, not reskinned into the host product's palette. This is
 * standard practice — most products show a white Google button on dark UI.
 */
export function GoogleButton({
  onClick,
  loading = false,
  disabled = false,
}: {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || disabled}
      aria-busy={loading || undefined}
      aria-label={loading ? "Continuing with Google…" : "Continue with Google"}
      className="inline-flex min-h-11 w-full items-center justify-center gap-3 rounded-md border border-[#dadce0] bg-white px-4 text-[14px] font-medium text-[#3c4043] shadow-sm transition-[background-color,box-shadow] duration-150 hover:bg-[#f8f9fa] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <svg
          className="size-[18px] shrink-0 animate-spin"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="6.5" stroke="#dadce0" strokeWidth="2" />
          <path
            d="M14.5 8A6.5 6.5 0 0 0 8 1.5"
            stroke="#4285F4"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <GoogleIcon />
      )}
      <span>{loading ? "Continuing…" : "Continue with Google"}</span>
    </button>
  );
}
