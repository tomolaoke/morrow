"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { IntelligenceItem } from "@/components/inbox/intelligence-item";
import { Button } from "@/components/ui/button";
import { UploadIcon } from "@/components/ui/icons";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { ErrorState, Notice } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { ApiError, requestExtraction } from "@/lib/api/client";
import { getRecentlyAnalyzedSources } from "@/lib/domain/queries";
import { formatCharCount, hasExtractableContent } from "@/lib/domain/sources";
import type { Source } from "@/lib/domain/types";
import {
  ACCEPTED_FILE_ACCEPT_ATTR,
  REQUEST_LIMITS,
} from "@/lib/validation/requests";

/** What the composer is doing, so the user always knows where they are. */
type Phase = "idle" | "reading" | "analyzing" | "done";

type Failure = { title: string; what: string; dataStatus: string; next: string };

/** One thing to turn into a Source: a file, some pasted text, or both. */
type SubmissionItem = { file?: File; text?: string; explicitTitle?: string };

export default function InboxPage() {
  const { workspace, addSource, analyzeSource, analyzingIds } = useWorkspace();

  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [lastSourceIds, setLastSourceIds] = useState<string[]>([]);
  const [extractionNotice, setExtractionNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const unanalyzed = workspace.sources.filter(
    (s) =>
      (s.analysis.status === "not_analyzed" || s.analysis.status === "failed") &&
      hasExtractableContent(s),
  );
  const unreadable = workspace.sources.filter(
    (s) => s.analysis.status === "not_analyzed" && !hasExtractableContent(s),
  );

  const overLimit = text.length > REQUEST_LIMITS.maxContentChars;
  const canSubmit =
    phase === "idle" && !overLimit && (text.trim().length > 0 || files.length > 0);

  /** Turns one file and/or one block of text into a saved, analyzed Source. */
  async function processItem(
    item: SubmissionItem,
  ): Promise<
    | { ok: true; source: Source; notice: string | null }
    | { ok: false; name: string; message: string }
  > {
    let content = (item.text ?? "").trim();
    let derivedTitle = item.explicitTitle?.trim() ?? "";
    let kind: Source["kind"] = "text";
    let fileName: string | undefined;
    let mimeType: string | undefined;
    let notice: string | null = null;
    let extractionMethod: Source["extractionMethod"];

    if (item.file) {
      try {
        const extracted = await requestExtraction(item.file);
        if (extracted.extracted) {
          // Pasted text and a file together: both are kept, file first.
          content = content
            ? `${extracted.text}\n\n---\n\n${content}`
            : extracted.text;
          extractionMethod = extracted.method;
        } else {
          // Accepted, but nothing Morrow can read yet. Kept honest rather
          // than pretending the file was analyzed.
          notice =
            extracted.reason ??
            "Content extraction isn't available for this file type yet.";
        }
        derivedTitle = derivedTitle || extracted.title;
        kind = "file";
        fileName = item.file.name;
        mimeType = item.file.type || undefined;
      } catch (error) {
        return {
          ok: false,
          name: item.file.name,
          message:
            error instanceof ApiError
              ? error.message
              : "The file could not be processed.",
        };
      }
    }

    // The source exists from this point on, whatever the AI does with it.
    const source = await addSource({
      content,
      title: derivedTitle || undefined,
      kind,
      fileName,
      mimeType,
      extractionMethod,
    });

    // Analysis only runs when there is text to analyze. A source with no
    // extractable content is still saved and visible; it just has nothing
    // for the AI to read yet.
    if (content.trim().length > 0) {
      await analyzeSource(source.id);
    }

    return { ok: true, source, notice };
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setFailure(null);
    setLastSourceIds([]);
    setExtractionNotice(null);

    // Each attached file becomes its own Source — bundling unrelated
    // documents into one blob would blur evidence grounding across them.
    // Typed text rides along with a single file (existing combined
    // behaviour); with several files, it becomes its own separate item.
    const items: SubmissionItem[] =
      files.length <= 1
        ? [{ file: files[0], text, explicitTitle: title }]
        : [
            ...files.map((f): SubmissionItem => ({ file: f })),
            ...(text.trim() ? [{ text } satisfies SubmissionItem] : []),
          ];

    setPhase(items.some((i) => i.file) ? "reading" : "analyzing");

    const createdIds: string[] = [];
    const failures: Array<{ name: string; message: string }> = [];
    let singleNotice: string | null = null;

    for (const item of items) {
      const result = await processItem(item);
      if (result.ok) {
        createdIds.push(result.source.id);
        if (items.length === 1) singleNotice = result.notice;
      } else {
        failures.push({ name: result.name, message: result.message });
      }
    }

    setPhase("done");
    setLastSourceIds(createdIds);
    setExtractionNotice(items.length === 1 ? singleNotice : null);

    if (failures.length > 0) {
      const allFailed = failures.length === items.length;
      setFailure({
        title: allFailed
          ? failures.length === 1
            ? "Morrow could not read that file"
            : "Morrow could not read those files"
          : "Some files could not be read",
        what: failures.map((f) => `"${f.name}": ${f.message}`).join(" "),
        dataStatus: allFailed
          ? "Nothing was saved. Anything you typed is still in the box below."
          : `${createdIds.length} of ${items.length} items were saved and analyzed.`,
        next: "Try the failed files again individually, or paste the content instead.",
      });
    }

    setText("");
    setTitle("");
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // Re-read from workspace so a single-item outcome reflects the real
  // analysis, not a stale copy. Multi-item batches skip this panel — the
  // "What Morrow has understood" feed below covers them.
  const resultSource =
    lastSourceIds.length === 1
      ? workspace.sources.find((s) => s.id === lastSourceIds[0])
      : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Inbox"
        title="Give Morrow something"
        description="Paste text or upload a file, and Morrow reads it: what it is, why it matters, and what you actually need to do — deadlines, payments, decisions and follow-ups."
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="source-title"
            className="mb-1.5 block text-sm font-medium text-ink-soft"
          >
            Title{" "}
            <span className="font-normal text-ink-muted">
              (optional — Morrow will derive one)
            </span>
          </label>
          <input
            id="source-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={REQUEST_LIMITS.maxTitleChars}
            placeholder="Electricity bill, employment offer, renewal notice…"
            className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
          />
        </div>

        <div>
          <label
            htmlFor="source-content"
            className="mb-1.5 block text-sm font-medium text-ink-soft"
          >
            Content
          </label>
          <textarea
            id="source-content"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder="Paste the bill, contract, email or notice here…"
            aria-describedby="content-hint"
            aria-invalid={overLimit || undefined}
            className="w-full resize-y rounded-md border border-line bg-surface p-3 font-mono text-[13px] leading-relaxed text-ink placeholder:font-sans placeholder:text-ink-muted focus:border-accent"
          />
          <p
            id="content-hint"
            className={
              overLimit
                ? "mt-1.5 text-xs text-danger"
                : "mt-1.5 text-xs text-ink-muted"
            }
          >
            {overLimit
              ? `That is ${text.length.toLocaleString()} characters — ${(text.length - REQUEST_LIMITS.maxContentChars).toLocaleString()} over the ${REQUEST_LIMITS.maxContentChars.toLocaleString()} limit. Split it into smaller pieces.`
              : `${text.length.toLocaleString()} / ${REQUEST_LIMITS.maxContentChars.toLocaleString()} characters`}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              id="source-file"
              type="file"
              multiple
              accept={ACCEPTED_FILE_ACCEPT_ATTR}
              onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
              className="sr-only"
            />
            {/* whitespace-nowrap keeps the icon and label on one line at
                every width — the button never has room to grow, only the
                page around it does. */}
            <label
              htmlFor="source-file"
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
            >
              <UploadIcon className="size-4 shrink-0" />
              {files.length > 0 ? "Add more files" : "Attach files"}
            </label>

            {files.length === 0 ? (
              <span className="text-xs text-ink-muted">
                Any file type except audio or video, up to{" "}
                {REQUEST_LIMITS.maxFileBytes / 1024 / 1024}MB each. Documents,
                PDFs and spreadsheets are read in full. Photos of bills or
                receipts are read with OCR where it&rsquo;s available — Morrow
                says plainly if it isn&rsquo;t, and other unrecognised formats
                are saved but not read yet.
              </span>
            ) : null}
          </div>

          {files.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {files.map((f, index) => (
                <li key={`${f.name}-${f.lastModified}-${index}`}>
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-sm border border-line bg-elevated py-1 pr-1.5 pl-2.5 text-xs text-ink-soft">
                    <span className="max-w-48 truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((prev) => prev.filter((_, i) => i !== index))
                      }
                      aria-label={`Remove ${f.name}`}
                      className="flex size-5 shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-card-hover hover:text-ink-soft"
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="inline-flex h-full items-center px-1.5 text-xs text-ink-muted underline-offset-2 hover:text-ink-soft hover:underline"
                >
                  Remove all
                </button>
              </li>
            </ul>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={!canSubmit}
            loading={phase === "reading" || phase === "analyzing"}
          >
            Analyze
          </Button>

          {/* The phase is announced, not just animated, so the wait is
              explained to screen reader users too. */}
          <p role="status" aria-live="polite" className="text-sm text-ink-muted">
            {phase === "reading"
              ? files.length > 1
                ? `Reading ${files.length} files…`
                : "Reading your file…"
              : phase === "analyzing"
                ? "Morrow is reading it and extracting what matters. This usually takes a few seconds."
                : ""}
          </p>
        </div>
      </form>

      {failure ? (
        <ErrorState
          title={failure.title}
          what={failure.what}
          dataStatus={failure.dataStatus}
          next={failure.next}
        />
      ) : null}

      {resultSource ? (
        <AnalysisOutcome source={resultSource} extractionNotice={extractionNotice} />
      ) : null}

      {/* A multi-item batch has no single outcome panel above, so those
          results should surface here rather than being excluded. */}
      <IntelligenceFeed
        excludeSourceIds={lastSourceIds.length === 1 ? lastSourceIds : []}
      />

      {unanalyzed.length > 0 ? (
        <section aria-labelledby="pending-heading" className="space-y-3">
          <div id="pending-heading">
            <SectionHeading title="Waiting to be analyzed" count={unanalyzed.length} />
          </div>

          <ul className="space-y-3">
            {unanalyzed.map((source) => (
              <li
                key={source.id}
                className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Link
                    href={`/sources/${source.id}`}
                    className="text-sm font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {source.title}
                  </Link>
                  <p className="mt-1 text-xs text-ink-muted">
                    {formatCharCount(source.charCount)}
                    {source.analysis.status === "failed" &&
                    source.analysis.error ? (
                      <>
                        {" · "}
                        <span className="text-danger">
                          {source.analysis.error.message}
                        </span>
                      </>
                    ) : null}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  loading={analyzingIds.has(source.id)}
                  onClick={() => analyzeSource(source.id)}
                >
                  {source.analysis.status === "failed" ? "Retry analysis" : "Analyze"}
                  <span className="sr-only"> {source.title}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {unreadable.length > 0 ? (
        <section aria-labelledby="unreadable-heading" className="space-y-3">
          <div id="unreadable-heading">
            <SectionHeading
              title="Captured, not yet readable"
              count={unreadable.length}
            />
          </div>
          <ul className="space-y-3">
            {unreadable.map((source) => (
              <li
                key={source.id}
                className="flex flex-col gap-1.5 rounded-lg border border-dashed border-line bg-elevated p-4"
              >
                <Link
                  href={`/sources/${source.id}`}
                  className="text-sm font-medium text-ink underline-offset-2 hover:underline"
                >
                  {source.title}
                </Link>
                <p className="text-xs text-ink-muted">
                  Content extraction isn&rsquo;t available for this file type
                  yet. The file was saved as a source, but there is nothing for
                  Morrow to analyze until you paste the text instead.
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/**
 * The intelligence inbox itself: what Morrow has already understood.
 *
 * `excludeSourceIds` keeps sources the user just submitted from appearing
 * twice — once in the immediate outcome notice above (single-item batches
 * only), and again here.
 */
function IntelligenceFeed({ excludeSourceIds }: { excludeSourceIds: string[] }) {
  const { workspace } = useWorkspace();
  const excluded = new Set(excludeSourceIds);
  const recent = getRecentlyAnalyzedSources(workspace, 6).filter(
    (s) => !excluded.has(s.id),
  );

  if (recent.length === 0) return null;

  return (
    <section aria-labelledby="understood-heading" className="space-y-3">
      <div id="understood-heading">
        <SectionHeading title="What Morrow has understood" count={recent.length} />
      </div>
      {recent.map((source) => (
        <IntelligenceItem key={source.id} source={source} workspace={workspace} />
      ))}
    </section>
  );
}

/** Outcome panel shown after a submission completes, success or failure. */
function AnalysisOutcome({
  source,
  extractionNotice,
}: {
  source: Source;
  extractionNotice: string | null;
}) {
  const { workspace, analyzeSource, analyzingIds } = useWorkspace();
  const extracted = workspace.commitments.filter((c) => c.sourceId === source.id);

  if (extractionNotice && !hasExtractableContent(source)) {
    return (
      <Notice
        tone="warn"
        action={
          <Link
            href={`/sources/${source.id}`}
            className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
          >
            View source
          </Link>
        }
      >
        <p className="font-medium text-ink">
          &ldquo;{source.title}&rdquo; was saved as a source.
        </p>
        <p className="mt-1.5 text-ink-muted">{extractionNotice}</p>
      </Notice>
    );
  }

  if (source.analysis.status === "failed") {
    const error = source.analysis.error;
    return (
      <ErrorState
        title="Morrow could not analyze that"
        what={error?.message ?? "The analysis did not complete."}
        dataStatus={`Your source "${source.title}" was saved, so nothing you submitted was lost.`}
        next="Try analyzing again. If it keeps failing, shorten the content and retry."
        action={
          <Button
            variant="primary"
            size="sm"
            loading={analyzingIds.has(source.id)}
            onClick={() => analyzeSource(source.id)}
          >
            Retry analysis
          </Button>
        }
      />
    );
  }

  if (source.analysis.status !== "analyzed") return null;

  return (
    <Notice
      action={
        <Link
          href={`/sources/${source.id}`}
          className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
        >
          View source
        </Link>
      }
    >
      <p className="font-medium text-ink">
        {extracted.length === 0
          ? `Morrow read "${source.title}" but found nothing you need to act on.`
          : `Morrow found ${extracted.length} ${extracted.length === 1 ? "action" : "actions"} in "${source.title}".`}
      </p>
      {source.analysis.summary ? (
        <p className="mt-1.5 text-ink-muted">{source.analysis.summary}</p>
      ) : null}
    </Notice>
  );
}
