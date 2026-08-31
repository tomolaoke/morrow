import Link from "next/link";
import { OcrBadge } from "@/components/sources/ocr-badge";
import { Badge } from "@/components/ui/badge";
import { TYPE_LABELS } from "@/lib/domain/commitments";
import { formatDueDate } from "@/lib/domain/dates";
import { getCommitmentsForSource, type Workspace } from "@/lib/domain/queries";
import type { Source } from "@/lib/domain/types";

const MAX_VISIBLE_COMMITMENTS = 3;

/**
 * One row in the Inbox's "recently understood" feed.
 *
 * This is the transformation the whole product exists to make visible:
 * SOURCE -> what it is -> why it matters -> what Morrow detected -> what to
 * do next. Every field here is real data already produced by analysis —
 * nothing is generated for display, it is only laid out to make the
 * transformation obvious at a glance rather than requiring a click into the
 * source to see it.
 */
export function IntelligenceItem({
  source,
  workspace,
}: {
  source: Source;
  workspace: Workspace;
}) {
  const commitments = getCommitmentsForSource(workspace, source.id);
  const visible = commitments.slice(0, MAX_VISIBLE_COMMITMENTS);
  const overflow = commitments.length - visible.length;
  const attentionCount = source.analysis.attentionItems?.length ?? 0;

  return (
    <article className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated font-mono text-[11px] font-bold text-ink-muted">
          {source.kind === "file" ? "FL" : "TX"}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/sources/${source.id}`}
              className="text-[15px] font-semibold text-ink underline-offset-2 hover:underline"
            >
              {source.title}
            </Link>
            {source.extractionMethod === "ocr" ? <OcrBadge /> : null}
            {attentionCount > 0 ? (
              <Badge tone="warn">
                {attentionCount} {attentionCount === 1 ? "thing" : "things"} worth
                noticing
              </Badge>
            ) : null}
          </div>

          {source.analysis.summary ? (
            <p className="mt-2 rounded-lg border-l-2 border-accent bg-elevated py-2 pl-3 pr-2 text-[13px] leading-relaxed text-ink-soft">
              <b className="font-semibold text-ink">Morrow read: </b>
              {source.analysis.summary}
            </p>
          ) : null}
        </div>
      </div>

      {visible.length > 0 ? (
        <div className="mt-3.5 border-t border-line pt-3.5">
          <p className="font-mono text-[10.5px] font-bold tracking-widest text-ink-muted uppercase">
            Morrow detected
          </p>
          <ul className="mt-2 space-y-1.5">
            {visible.map((commitment) => (
              <li key={commitment.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-ink-soft">
                  {commitment.title}
                </span>
                <Badge>{TYPE_LABELS[commitment.type]}</Badge>
                {commitment.dueAt ? (
                  <Badge tone="accent">{formatDueDate(commitment.dueAt)}</Badge>
                ) : null}
              </li>
            ))}
          </ul>
          {overflow > 0 ? (
            <p className="mt-1.5 text-xs text-ink-muted">
              +{overflow} more {overflow === 1 ? "action" : "actions"}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-3.5 border-t border-line pt-3.5 text-sm text-ink-muted">
          Morrow read this and found nothing you need to act on.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={`/sources/${source.id}`}
          className="inline-flex min-h-8 items-center rounded-md px-3 text-[13px] font-medium text-ink-soft transition-colors hover:bg-card-hover hover:text-ink"
        >
          View source
        </Link>
        {commitments.length > 0 ? (
          <Link
            href="/actions"
            className="inline-flex min-h-8 items-center rounded-md px-3 text-[13px] font-medium text-ink-soft transition-colors hover:bg-card-hover hover:text-ink"
          >
            View in Actions
          </Link>
        ) : null}
      </div>
    </article>
  );
}
