"use client";

import Link from "next/link";
import { useState } from "react";
import { CommitmentCard } from "@/components/actions/commitment-card";
import { MorrowInsight } from "@/components/ai/morrow-insight";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState, LoadingRows } from "@/components/ui/states";
import { SparkIcon } from "@/components/ui/icons";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { formatDueDate, greetingFor } from "@/lib/domain/dates";
import { buildDailyInsight } from "@/lib/domain/insight";
import {
  getRecentSources,
  getTodayActions,
  getUpcomingDeadlines,
  getWorkspaceStats,
  isWorkspaceEmpty,
} from "@/lib/domain/queries";

export default function TodayPage() {
  const { status, workspace, loadDemoWorkspace, preferences } = useWorkspace();
  const [loadingDemo, setLoadingDemo] = useState(false);

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Today" />
        <LoadingRows rows={3} />
      </div>
    );
  }

  // Past this point we are necessarily on the client: `status` only becomes
  // "ready" after the provider has loaded from browser storage. Reading the
  // clock here therefore uses the viewer's real local time with no risk of a
  // hydration mismatch, and refreshes naturally on every render.
  const now = new Date();

  const todayActions = getTodayActions(workspace, now);
  const upcoming = getUpcomingDeadlines(workspace, now, 5);
  const recent = getRecentSources(workspace, 4);
  const stats = getWorkspaceStats(workspace, now);

  if (isWorkspaceEmpty(workspace)) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={greetingFor(now)}
          title="Nothing in Morrow yet"
          description="Give Morrow something you have received — a bill, a contract, an email, a notice. It will tell you what you actually need to do about it."
        />

        <EmptyState
          icon={<SparkIcon className="size-8" />}
          title="Start with one document"
          description="Paste text or upload a file in the Inbox. Morrow reads it, then extracts the deadlines, payments and decisions buried inside."
          action={
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/inbox"
                className="inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-active"
              >
                Add something to the Inbox
              </Link>
              <Button
                size="lg"
                loading={loadingDemo}
                onClick={async () => {
                  setLoadingDemo(true);
                  try {
                    await loadDemoWorkspace();
                  } finally {
                    setLoadingDemo(false);
                  }
                }}
              >
                Load demo workspace
              </Button>
            </div>
          }
        />

        <p className="text-center text-xs text-ink-muted">
          The demo workspace contains five clearly-labelled fictional documents
          so you can explore Morrow immediately. You can remove it at any time
          from Settings.
        </p>
      </div>
    );
  }

  const attentionCount = todayActions.length;
  const insight = buildDailyInsight(workspace, now);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={greetingFor(now)} title="Today" />

      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <MorrowInsight insight={insight} hasAttention={attentionCount > 0} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <StatTile label="Needs attention" value={attentionCount} />
          <StatTile label="Completed" value={stats.completed} />
        </div>
      </div>

      {preferences.demoLoaded ? (
        <p className="rounded-md border border-line bg-elevated px-4 py-2.5 text-xs text-ink-muted">
          This workspace includes demo data — fictional documents labelled as
          such. Remove it from Settings whenever you like.
        </p>
      ) : null}

      {attentionCount > 0 ? (
        <section aria-labelledby="today-heading" className="space-y-3">
          <div id="today-heading">
            <SectionHeading title="Needs attention" count={attentionCount} />
          </div>
          {todayActions.map((commitment) => (
            <CommitmentCard key={commitment.id} commitment={commitment} />
          ))}
        </section>
      ) : null}

      {upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-heading" className="space-y-3">
          <div id="upcoming-heading">
            <SectionHeading title="Coming up" count={stats.upcoming} />
          </div>

          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-card">
            {upcoming.map((commitment) => (
              <li key={commitment.id}>
                <Link
                  href="/actions"
                  className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-card-hover"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {commitment.title}
                  </span>
                  <Badge>{formatDueDate(commitment.dueAt, now)}</Badge>
                </Link>
              </li>
            ))}
          </ul>

          {stats.upcoming > upcoming.length ? (
            <Link
              href="/actions"
              className="inline-block text-sm text-accent-soft underline-offset-2 hover:underline"
            >
              See all {stats.upcoming} upcoming actions
            </Link>
          ) : null}
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section aria-labelledby="recent-heading" className="space-y-3">
          <div id="recent-heading">
            <SectionHeading title="Recently captured" />
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {recent.map((source) => (
              <li key={source.id}>
                <Link
                  href={`/sources/${source.id}`}
                  className="flex h-full flex-col rounded-lg border border-line bg-card p-4 transition-colors hover:border-line-strong hover:bg-card-hover"
                >
                  <span className="text-sm font-medium text-ink">
                    {source.title}
                  </span>
                  <span className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                    {source.analysis.summary ??
                      (source.analysis.status === "not_analyzed"
                        ? "Not analyzed yet."
                        : "Analysis unavailable.")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-lg border border-line bg-elevated p-5">
        <h2 className="text-sm font-medium text-ink">Ask Morrow about any of this</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
          Morrow answers from your workspace — what is due, what you owe, and
          why something was flagged.
        </p>
        <Link
          href="/ask"
          className="mt-4 inline-flex min-h-10 items-center rounded-md border border-line-strong bg-card px-4 text-sm font-medium text-ink transition-colors hover:bg-card-hover"
        >
          Open Ask Morrow
        </Link>
      </section>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-card p-4">
      <span className="font-mono text-[10.5px] font-bold tracking-widest text-ink-muted uppercase">
        {label}
      </span>
      <span className="font-mono text-3xl font-extrabold tracking-tight text-ink tabular-nums">
        {value}
      </span>
    </div>
  );
}
