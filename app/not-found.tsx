import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-5">
      <div className="w-full max-w-md text-center">
        <p className="font-mono text-sm text-ink-muted">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
          That page does not exist
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          The link may be wrong, or the page may have been removed. Your
          workspace is unaffected.
        </p>
        <Link
          href="/today"
          className="mt-6 inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-active"
        >
          Go to Today
        </Link>
      </div>
    </div>
  );
}
