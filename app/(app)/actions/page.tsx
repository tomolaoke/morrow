"use client";

import Link from "next/link";
import { useState } from "react";
import { CommitmentCard } from "@/components/actions/commitment-card";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState, LoadingRows } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { groupByTemporalBucket } from "@/lib/domain/commitments";
import { BUCKET_LABELS } from "@/lib/domain/dates";
import {
  getActiveCommitments,
  getCompletedCommitments,
  getDismissedCommitments,
  getSnoozedCommitments,
  type Workspace,
} from "@/lib/domain/queries";
import type { Commitment } from "@/lib/domain/types";
import { cn } from "@/lib/utils/cn";

const FILTERS = [
  { id: "active", label: "Active" },
  { id: "snoozed", label: "Snoozed" },
  { id: "completed", label: "Completed" },
  { id: "dismissed", label: "Dismissed" },
] as const;

type Filter = (typeof FILTERS)[number]["id"];

export default function ActionsPage() {
  const { status, workspace } = useWorkspace();
  const [filter, setFilter] = useState<Filter>("active");

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Actions" />
        <LoadingRows rows={4} />
      </div>
    );
  }

  // "ready" is only reachable on the client, so the viewer's clock is safe to
  // read here — see the same note on the Today page.
  const now = new Date();

  const counts = {
    active: getActiveCommitments(workspace, now).length,
    snoozed: getSnoozedCommitments(workspace, now).length,
    completed: getCompletedCommitments(workspace).length,
    dismissed: getDismissedCommitments(workspace).length,
  };

  const total = workspace.commitments.length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Actions"
        title="Everything Morrow found"
        description="Commitments extracted from your sources, grouped by when they need you. Morrow decides the timing from the dates it extracted — it never guesses what is overdue."
      />

      {total === 0 ? (
        <EmptyState
          title="No actions yet"
          description="Actions appear here once Morrow has analyzed a source. Add a document in the Inbox to get started."
          action={
            <Link
              href="/inbox"
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-active"
            >
              Go to Inbox
            </Link>
          }
        />
      ) : (
        <>
          {/* Radio-group semantics: these are mutually exclusive views of one
              list, which a screen reader should hear as a single choice. */}
          <div
            role="radiogroup"
            aria-label="Filter actions by status"
            className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
          >
            {FILTERS.map((option) => {
              const selected = filter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setFilter(option.id)}
                  className={cn(
                    "min-h-9 shrink-0 rounded-lg px-3 text-sm font-semibold transition-colors",
                    selected
                      ? "bg-ink text-ink-inverse"
                      : "border border-line text-ink-muted hover:bg-elevated hover:text-ink-soft",
                  )}
                >
                  {option.label}
                  <span className="ml-2 font-mono text-xs tabular-nums opacity-70">
                    {counts[option.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {filter === "active" ? (
            <ActiveList workspace={workspace} now={now} />
          ) : (
            <FlatList
              commitments={
                filter === "snoozed"
                  ? getSnoozedCommitments(workspace, now)
                  : filter === "completed"
                    ? getCompletedCommitments(workspace)
                    : getDismissedCommitments(workspace)
              }
              emptyLabel={
                filter === "snoozed"
                  ? "Nothing is snoozed."
                  : filter === "completed"
                    ? "Nothing completed yet."
                    : "Nothing dismissed."
              }
            />
          )}
        </>
      )}
    </div>
  );
}

function ActiveList({ workspace, now }: { workspace: Workspace; now: Date }) {
  const active = getActiveCommitments(workspace, now);
  const groups = groupByTemporalBucket(active, now);

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Nothing active"
        description="Every action has been completed, dismissed or snoozed. Check the other tabs to see them."
      />
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
      {groups.map((group) => (
        <section
          key={group.bucket}
          aria-labelledby={`bucket-${group.bucket}`}
          className="min-w-0 space-y-3 rounded-xl border border-line bg-elevated p-3"
        >
          <div id={`bucket-${group.bucket}`} className="px-1 pt-1">
            <SectionHeading
              title={BUCKET_LABELS[group.bucket]}
              count={group.commitments.length}
            />
          </div>
          <div className="space-y-3">
            {group.commitments.map((commitment) => (
              <CommitmentCard key={commitment.id} commitment={commitment} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function FlatList({
  commitments,
  emptyLabel,
}: {
  commitments: Commitment[];
  emptyLabel: string;
}) {
  if (commitments.length === 0) {
    return <EmptyState title={emptyLabel} description="Nothing to show in this view." />;
  }

  return (
    <div className="space-y-3">
      {commitments.map((commitment) => (
        <CommitmentCard key={commitment.id} commitment={commitment} />
      ))}
    </div>
  );
}
