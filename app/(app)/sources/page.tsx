"use client";

import Link from "next/link";
import { SourceCard } from "@/components/sources/source-card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingRows } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { sortSourcesByRecency } from "@/lib/domain/queries";

export default function SourcesPage() {
  const { status, workspace } = useWorkspace();

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Sources" />
        <LoadingRows rows={3} />
      </div>
    );
  }

  const sources = sortSourcesByRecency(workspace.sources);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sources"
        title="Everything Morrow knows started here"
        description="Every source keeps its original text, what Morrow understood from it, and the actions that came out of it — the whole chain stays visible."
      />

      {sources.length === 0 ? (
        <EmptyState
          title="No sources yet"
          description="Anything you paste or upload appears here, along with Morrow's analysis of it."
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
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sources.map((source) => (
            <li key={source.id}>
              <SourceCard source={source} workspace={workspace} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
