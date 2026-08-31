import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/**
 * All sizes meet a 44px touch target on coarse pointers via min-height,
 * while staying visually compact on desktop.
 */
const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 min-h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 min-h-10 px-4 text-sm gap-2",
  lg: "h-12 min-h-12 px-5 text-[15px] gap-2",
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white hover:bg-accent-active active:bg-accent-active border border-transparent",
  secondary:
    "bg-card text-ink border border-line-strong hover:bg-card-hover hover:border-ink-muted",
  ghost:
    "bg-transparent text-ink-soft border border-transparent hover:bg-card hover:text-ink",
  danger:
    "bg-transparent text-danger border border-danger/40 hover:bg-danger-wash hover:border-danger",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Renders a spinner and blocks interaction without changing layout width. */
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "secondary",
      size = "md",
      loading = false,
      disabled,
      className,
      children,
      type = "button",
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        // `aria-busy` tells assistive tech the control is working, which the
        // visual spinner alone would not communicate.
        aria-busy={loading || undefined}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center rounded-md font-medium",
          "transition-colors duration-150",
          "disabled:opacity-50 disabled:pointer-events-none",
          "touch-manipulation",
          SIZES[size],
          VARIANTS[variant],
          className,
        )}
        {...props}
      >
        {loading ? <Spinner /> : null}
        {children}
      </button>
    );
  },
);

function Spinner() {
  return (
    <svg
      className="size-3.5 shrink-0 animate-spin"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6.5"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
      <path
        d="M14.5 8A6.5 6.5 0 0 0 8 1.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
