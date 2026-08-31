import Link from "next/link";
import { ChainStage, type ChainStageState } from "@/components/sources/chain-stage";
import { OcrBadge } from "@/components/sources/ocr-badge";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { TYPE_LABELS } from "@/lib/domain/commitments";
import { formatAbsoluteDate, formatDueDate } from "@/lib/domain/dates";
import { getCommitmentsForSource, type Workspace } from "@/lib/domain/queries";
import { formatCharCount, hasExtractableContent } from "@/lib/domain/sources";
import type { AnalysisStatus, Source } from "@/lib/domain/types";

const STATUS_LABEL: Record<AnalysisStatus, string> = {
  not_analyzed: "Not analyzed",
  analyzing: "Analyzing",
  analyzed: "Analyzed",
  failed: "Analysis failed",
};

const STATUS_TONE: Record<AnalysisStatus, BadgeTone> = {
  not_analyzed: "neutral",
  analyzing: "accent",
  analyzed: "success",
  failed: "danger",
};

const MAX_VISIBLE_COMMITMENTS = 3;

/**
 * One row on the Sources page.
 *
 * Makes the product's core transformation visible per-item: what was
 * captured, whether Morrow has understood it yet, and what came out of it —
 * the chain of dots at the bottom is a compact, always-honest restatement of
 * exactly that, never a decoration standing in for real status.
 */
export function SourceCard({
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
  const extractable = hasExtractableContent(source);

  const understoodStage: ChainStageState =
    source.analysis.status === "analyzed"
      ? "done"
      : source.analysis.status === "failed"
        ? "failed"
        : source.analysis.status === "analyzing"
          ? "pending"
          : "muted";

  return (
    <article className="flex h-full flex-col rounded-xl border border-line bg-card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated font-mono text-[11px] font-bold text-ink-muted">
          {source.kind === "file" ? "FL" : "TX"}
        </span>
        <Link
          href={`/sources/${source.id}`}
          className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink underline-offset-2 hover:underline"
        >
          {source.title}
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[source.analysis.status]}>
          {STATUS_LABEL[source.analysis.status]}
        </Badge>
        {source.extractionMethod === "ocr" ? <OcrBadge /> : null}
        {!extractable ? (
          <Badge tone="warn">Can&rsquo;t read this format yet</Badge>
        ) : null}
        {attentionCount > 0 ? (
          <Badge tone="warn">
            {attentionCount} {attentionCount === 1 ? "thing" : "things"} worth
            noticing
          </Badge>
        ) : null}
      </div>

      {source.analysis.status === "analyzed" && source.analysis.summary ? (
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
          {source.analysis.summary}
        </p>
      ) : source.analysis.status === "failed" && source.analysis.error ? (
        <p className="mt-1.5 text-sm leading-relaxed text-danger">
          {source.analysis.error.message}
        </p>
      ) : source.analysis.status === "not_analyzed" && !extractable ? (
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          Content extraction isn&rsquo;t available for this file type yet —
          captured as a source, but there is nothing yet for Morrow to read.
        </p>
      ) : source.analysis.status === "analyzing" ? (
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          Morrow is reading this now…
        </p>
      ) : null}

      {visible.length > 0 ? (
        <ul className="mt-3 space-y-1">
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
          {overflow > 0 ? (
            <li className="text-xs text-ink-muted">
              +{overflow} more {overflow === 1 ? "action" : "actions"}
            </li>
          ) : null}
        </ul>
      ) : null}

      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs">
        <ChainStage label="Captured" state="done" />
        <ChainStage
          label={
            source.analysis.status === "failed"
              ? "Understanding failed"
              : "Understood"
          }
          state={understoodStage}
        />
        <ChainStage
          label={
            commitments.length > 0
              ? `${commitments.length} ${commitments.length === 1 ? "action" : "actions"}`
              : "No actions yet"
          }
          state={commitments.length > 0 ? "done" : "muted"}
        />
      </div>

      <p className="mt-2 text-xs text-ink-muted">
        {formatAbsoluteDate(source.createdAt)} · {formatCharCount(source.charCount)}
      </p>
    </article>
  );
}
