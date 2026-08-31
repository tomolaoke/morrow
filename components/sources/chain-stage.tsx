/**
 * One stage in the Source -> Understanding -> Commitments chain.
 *
 * Deliberately text-first: the dot is decorative (aria-hidden) and the label
 * always carries the real meaning, so nothing depends on colour or shape
 * alone to be understood. Shared between the Sources list and the source
 * detail page so the same chain reads consistently in both places.
 */
export type ChainStageState = "done" | "pending" | "failed" | "muted";

export function ChainStage({
  label,
  state,
}: {
  label: string;
  state: ChainStageState;
}) {
  const dotClass =
    state === "done"
      ? "bg-success"
      : state === "failed"
        ? "bg-danger"
        : state === "pending"
          ? "bg-accent-soft animate-pulse-soft"
          : "bg-line-strong";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dotClass}`} />
      <span className={state === "muted" ? "text-ink-muted" : "text-ink-soft"}>
        {label}
      </span>
    </span>
  );
}
