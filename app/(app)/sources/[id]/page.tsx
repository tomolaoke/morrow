"use client";

import Link from "next/link";
import { use, useState } from "react";
import { CommitmentCard } from "@/components/actions/commitment-card";
import { ChainStage, type ChainStageState } from "@/components/sources/chain-stage";
import { OcrBadge } from "@/components/sources/ocr-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TrashIcon } from "@/components/ui/icons";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingRows } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { formatAbsoluteDate } from "@/lib/domain/dates";
import { getCommitmentsForSource, getSourceById } from "@/lib/domain/queries";
import { formatCharCount, hasExtractableContent } from "@/lib/domain/sources";
import { useRouter } from "next/navigation";

export default function SourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { status, workspace, analyzeSource, analyzingIds, deleteSource } =
    useWorkspace();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Source" />
        <LoadingRows rows={3} />
      </div>
    );
  }

  const source = getSourceById(workspace, id);

  if (!source) {
    return (
      <EmptyState
        title="That source is not here"
        description="It may have been deleted, or this link may point at a workspace on another device. Morrow stores your workspace in this browser only."
        action={
          <Link
            href="/sources"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-active"
          >
            Back to Sources
          </Link>
        }
      />
    );
  }

  const commitments = getCommitmentsForSource(workspace, source.id);
  const analysis = source.analysis;
  const analyzing = analyzingIds.has(source.id);
  const extractable = hasExtractableContent(source);

  const understoodStage: ChainStageState =
    analysis.status === "analyzed"
      ? "done"
      : analysis.status === "failed"
        ? "failed"
        : analysis.status === "analyzing"
          ? "pending"
          : "muted";

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/sources"
          className="text-sm text-ink-muted underline-offset-2 hover:text-ink-soft hover:underline"
        >
          ← All sources
        </Link>
      </div>

      <PageHeader
        eyebrow={source.kind === "file" ? (source.fileName ?? "File") : "Pasted text"}
        title={source.title}
        description={`Captured ${formatAbsoluteDate(source.createdAt)} · ${formatCharCount(source.charCount)}`}
        action={
          // Analyzing a source with nothing extractable would just round-trip
          // to a validation error — offer the button only when it could work.
          extractable ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="primary"
                loading={analyzing}
                onClick={() => analyzeSource(source.id)}
              >
                {analysis.status === "analyzed" ? "Re-analyze" : "Analyze"}
              </Button>
            </div>
          ) : undefined
        }
      />

      {source.extractionMethod === "ocr" ? (
        <div>
          <OcrBadge />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        <ChainStage label="Captured" state="done" />
        <ChainStage
          label={analysis.status === "failed" ? "Understanding failed" : "Understood"}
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

      {/* --- What Morrow understood ------------------------------------- */}

      {analysis.status === "analyzed" && analysis.summary ? (
        <section aria-labelledby="summary-heading" className="space-y-3">
          <div id="summary-heading">
            <SectionHeading title="What Morrow understood" />
          </div>
          <div className="rounded-lg border border-line bg-card p-5">
            <p className="text-sm leading-relaxed text-ink-soft">
              {analysis.summary}
            </p>
            {analysis.model ? (
              <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
                Extracted by {analysis.model} using prompt{" "}
                {analysis.promptVersion ?? "unknown"} on{" "}
                {formatAbsoluteDate(analysis.analyzedAt)}.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {analysis.status === "failed" && analysis.error ? (
        <ErrorState
          title="Analysis failed"
          what={analysis.error.message}
          dataStatus="Your original text is safe and shown in full below."
          next="Try analyzing again, or shorten the content if it is very long."
          action={
            <Button
              variant="primary"
              size="sm"
              loading={analyzing}
              onClick={() => analyzeSource(source.id)}
            >
              Retry analysis
            </Button>
          }
        />
      ) : null}

      {analysis.status === "not_analyzed" ? (
        <div className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
          {extractable
            ? "This source has not been analyzed yet. Analyze it to extract deadlines, payments and decisions."
            : "Content extraction isn't available for this file type yet, so there is nothing yet for Morrow to analyze. The file was still captured as a source — you can paste the text instead if you have it."}
        </div>
      ) : null}

      {/* --- Attention items -------------------------------------------- */}

      {analysis.attentionItems && analysis.attentionItems.length > 0 ? (
        <section aria-labelledby="attention-heading" className="space-y-3">
          <div id="attention-heading">
            <SectionHeading
              title="Worth noticing"
              count={analysis.attentionItems.length}
            />
          </div>

          {analysis.attentionItems.map((item, index) => (
            <article
              key={index}
              className="rounded-lg border border-line bg-card p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    item.severity === "high"
                      ? "danger"
                      : item.severity === "medium"
                        ? "warn"
                        : "neutral"
                  }
                >
                  {item.severity === "high"
                    ? "High severity"
                    : item.severity === "medium"
                      ? "Medium severity"
                      : "Low severity"}
                </Badge>
              </div>

              <h3 className="mt-3 text-[15px] font-medium text-ink">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {item.detail}
              </p>

              {item.evidence.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {item.evidence.map((evidence, i) => (
                    <blockquote
                      key={i}
                      className="border-l-2 border-accent/50 bg-elevated py-2 pl-3 pr-2 text-xs leading-relaxed text-ink-soft"
                    >
                      &ldquo;{evidence.text}&rdquo;
                    </blockquote>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-ink-muted">Evidence unavailable.</p>
              )}
            </article>
          ))}
        </section>
      ) : null}

      {/* --- Open questions --------------------------------------------- */}

      {analysis.questions && analysis.questions.length > 0 ? (
        <section aria-labelledby="questions-heading" className="space-y-3">
          <div id="questions-heading">
            <SectionHeading title="Morrow was unsure about" />
          </div>
          <ul className="space-y-2 rounded-lg border border-line bg-card p-5">
            {analysis.questions.map((question, index) => (
              <li
                key={index}
                className="flex gap-2.5 text-sm leading-relaxed text-ink-soft"
              >
                <span aria-hidden="true" className="text-ink-muted">
                  ?
                </span>
                {question}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* --- Extracted actions ------------------------------------------ */}

      <section aria-labelledby="actions-heading" className="space-y-3">
        <div id="actions-heading">
          <SectionHeading title="Actions from this source" count={commitments.length} />
        </div>

        {commitments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-5 text-sm text-ink-muted">
            {analysis.status === "analyzed"
              ? "Morrow read this and found nothing you need to act on. That is a real result, not a failure."
              : "No actions yet."}
          </p>
        ) : (
          commitments.map((commitment) => (
            <CommitmentCard
              key={commitment.id}
              commitment={commitment}
              showSource={false}
            />
          ))
        )}
      </section>

      {/* --- Original text ---------------------------------------------- */}

      <section aria-labelledby="original-heading" className="space-y-3">
        <div id="original-heading">
          <SectionHeading title="What you gave Morrow" />
        </div>
        <details className="rounded-lg border border-line bg-card">
          <summary className="min-h-11 cursor-pointer list-none px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">
            Show the original text
          </summary>
          <pre className="max-h-96 overflow-auto border-t border-line px-5 py-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink-muted">
            {source.content}
          </pre>
        </details>
      </section>

      {/* --- Danger zone ------------------------------------------------- */}

      <section className="rounded-lg border border-danger/30 p-5">
        <h2 className="text-sm font-medium text-ink">Delete this source</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          This removes the source and the {commitments.length}{" "}
          {commitments.length === 1 ? "action" : "actions"} extracted from it.
          It cannot be undone.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {confirmingDelete ? (
            <>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  await deleteSource(source.id);
                  router.push("/sources");
                }}
              >
                <TrashIcon className="size-3.5" />
                Yes, delete permanently
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="danger" size="sm" onClick={() => setConfirmingDelete(true)}>
              <TrashIcon className="size-3.5" />
              Delete source
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
