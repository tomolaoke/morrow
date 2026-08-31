"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { OcrBadge } from "@/components/sources/ocr-badge";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckIcon, ChevronIcon, ClockIcon } from "@/components/ui/icons";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import {
  confidenceLabel,
  formatAmount,
  PRIORITY_LABELS,
  TYPE_LABELS,
} from "@/lib/domain/commitments";
import { formatDueDate, getTemporalBucket } from "@/lib/domain/dates";
import type { Commitment } from "@/lib/domain/types";
import { cn } from "@/lib/utils/cn";

/** Colour is paired with text in every case, never used as the sole signal. */
const BUCKET_TONE: Record<string, BadgeTone> = {
  overdue: "danger",
  today: "warn",
  tomorrow: "accent",
  this_week: "neutral",
  upcoming: "neutral",
  no_date: "neutral",
};

const PRIORITY_TONE: Record<Commitment["priority"], BadgeTone> = {
  high: "danger",
  medium: "warn",
  low: "neutral",
};

export function CommitmentCard({
  commitment,
  showSource = true,
}: {
  commitment: Commitment;
  showSource?: boolean;
}) {
  const {
    completeCommitment,
    reopenCommitment,
    snoozeCommitment,
    dismissCommitment,
    workspace,
  } = useWorkspace();

  const [busy, setBusy] = useState<null | "complete" | "snooze" | "dismiss" | "reopen">(
    null,
  );
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const evidenceId = useId();
  const titleId = useId();

  const bucket = getTemporalBucket(commitment);
  const amount = formatAmount(commitment.amount);
  const source = workspace.sources.find((s) => s.id === commitment.sourceId);
  const isCompleted = commitment.status === "completed";
  const isDismissed = commitment.status === "dismissed";

  /** Wraps an action so the button can show progress and never double-fire. */
  const run = (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => async () => {
    setBusy(kind);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "rounded-xl border bg-card p-4 transition-colors sm:p-5",
        isCompleted || isDismissed
          ? "border-line opacity-70"
          : "border-line hover:border-line-strong",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={BUCKET_TONE[bucket] ?? "neutral"}>
          <ClockIcon className="size-3" />
          {formatDueDate(commitment.dueAt)}
        </Badge>

        <Badge>{TYPE_LABELS[commitment.type]}</Badge>

        {commitment.priority !== "low" && !isCompleted ? (
          <Badge tone={PRIORITY_TONE[commitment.priority]}>
            {PRIORITY_LABELS[commitment.priority]}
          </Badge>
        ) : null}

        {isCompleted ? (
          <Badge tone="success">
            <CheckIcon className="size-3" />
            Completed
          </Badge>
        ) : null}

        {isDismissed ? <Badge>Dismissed</Badge> : null}

        {commitment.status === "snoozed" ? <Badge>Snoozed</Badge> : null}
      </div>

      <h3
        id={titleId}
        className={cn(
          "mt-3 text-[15px] leading-snug font-medium text-ink sm:text-base",
          isCompleted && "line-through decoration-ink-muted",
        )}
      >
        {commitment.title}
      </h3>

      {amount ? (
        <p className="mt-1.5 font-mono text-lg font-semibold tracking-tight text-ink tabular-nums">
          {amount}
        </p>
      ) : null}

      {commitment.description ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {commitment.description}
        </p>
      ) : null}

      {showSource && source ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          <span className="font-medium tracking-wide text-ink-muted uppercase">
            Created from
          </span>
          <Link
            href={`/sources/${source.id}`}
            className="text-accent-soft underline-offset-2 hover:underline"
          >
            {source.title}
          </Link>
          {source.extractionMethod === "ocr" ? <OcrBadge /> : null}
        </p>
      ) : null}

      {/* Provenance. Collapsed by default so cards stay scannable, but always
          one keystroke away — this is the product's core trust feature. */}
      <div className="mt-4 flex items-center gap-3 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => setEvidenceOpen((open) => !open)}
          aria-expanded={evidenceOpen}
          aria-controls={evidenceId}
          // An explicit label: the visible text alone would repeat identically
          // on every card, and concatenating extra spans produces a run-on name.
          aria-label={`Why Morrow flagged ${commitment.title}`}
          className="flex min-h-9 flex-1 items-center gap-1.5 text-left text-xs font-medium text-ink-muted hover:text-ink-soft"
        >
          <ChevronIcon
            className={cn(
              "size-3.5 transition-transform",
              evidenceOpen && "rotate-90",
            )}
          />
          Why Morrow flagged this
        </button>

        {/* Outside the button, so it is not swallowed into its name. */}
        <span className="text-[11px] text-ink-muted">
          {confidenceLabel(commitment.confidence)}
        </span>
      </div>

      <div>
        {evidenceOpen ? (
          <div id={evidenceId} className="mt-3 space-y-2">
            {commitment.evidence.length > 0 ? (
              commitment.evidence.map((item, index) => (
                <blockquote
                  key={index}
                  className="border-l-2 border-accent/50 bg-elevated py-2 pl-3 pr-2 text-xs leading-relaxed text-ink-soft"
                >
                  <p>&ldquo;{item.text}&rdquo;</p>
                  {item.sourceReference ? (
                    <cite className="mt-1 block text-[11px] not-italic text-ink-muted">
                      {item.sourceReference}
                    </cite>
                  ) : null}
                </blockquote>
              ))
            ) : (
              /* Deliberate: we show absence rather than inventing a quote. */
              <p className="text-xs leading-relaxed text-ink-muted">
                Evidence unavailable. Morrow could not verify a supporting quote
                from the source for this item, so none is shown. Open the source
                to check it yourself.
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {/* Each control carries an explicit aria-label naming the commitment.
            Without it a screen reader hears "Complete" repeated identically
            down a list of cards, with no way to tell which is which. */}
        {isCompleted || isDismissed ? (
          <Button
            size="sm"
            aria-label={`Reopen ${commitment.title}`}
            loading={busy === "reopen"}
            onClick={run("reopen", () => reopenCommitment(commitment.id))}
          >
            Reopen
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="primary"
              aria-label={`Complete ${commitment.title}`}
              loading={busy === "complete"}
              onClick={run("complete", () => completeCommitment(commitment.id))}
            >
              <CheckIcon className="size-3.5" />
              Complete
            </Button>

            <Button
              size="sm"
              aria-label={`Snooze ${commitment.title} for 1 day`}
              loading={busy === "snooze"}
              onClick={run("snooze", () => snoozeCommitment(commitment.id, 1))}
            >
              Snooze 1 day
            </Button>

            <Button
              size="sm"
              variant="ghost"
              aria-label={`Dismiss ${commitment.title}`}
              loading={busy === "dismiss"}
              onClick={run("dismiss", () => dismissCommitment(commitment.id))}
            >
              Dismiss
            </Button>
          </>
        )}

        {source ? (
          // A real link, not a button wrapping one: it must open in a new tab
          // on middle-click and be announced as a link.
          <Link
            href={`/sources/${source.id}`}
            aria-label={`View the source of ${commitment.title}: ${source.title}`}
            className="ml-auto inline-flex min-h-8 items-center rounded-md px-3 text-[13px] font-medium text-ink-soft transition-colors hover:bg-card-hover hover:text-ink"
          >
            View source
          </Link>
        ) : null}
      </div>
    </article>
  );
}
