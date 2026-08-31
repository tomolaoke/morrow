"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import type { Workflow } from "@/lib/domain/types";
import { newWorkflowId } from "@/lib/utils/id";

/**
 * Morrow Community.
 *
 * A workflow library, not a social network: no follows, likes, feeds or
 * profiles. The only verbs are browse, use and publish.
 *
 * HONEST SCOPE: publishing is local to this browser. There is no server, no
 * account and no sharing between users in this build. The page says so
 * plainly rather than implying a network that does not exist.
 */
export default function CommunityPage() {
  const router = useRouter();
  const { workflows, importWorkflow, publishWorkflow, deleteWorkflow } =
    useWorkspace();

  const [importing, setImporting] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);

  const mine = workflows.filter((w) => !w.builtIn);
  const bundled = workflows.filter((w) => w.builtIn);

  async function use(workflow: Workflow) {
    setImporting(workflow.id);
    try {
      const source = await importWorkflow(workflow);
      router.push(`/sources/${source.id}`);
    } finally {
      setImporting(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Community"
        title="Workflows worth reusing"
        description="Checklists for situations that repeat. Import one and its steps become real actions in your workspace."
        action={
          <Button variant="primary" onClick={() => setComposing((v) => !v)}>
            {composing ? "Cancel" : "Publish a workflow"}
          </Button>
        }
      />

      <Notice>
        Workflows you publish are saved in this browser only. Morrow has no
        accounts or server-side sharing yet, so nothing here is visible to
        anyone else.
      </Notice>

      {composing ? (
        <WorkflowComposer
          onCancel={() => setComposing(false)}
          onPublish={async (workflow) => {
            await publishWorkflow(workflow);
            setComposing(false);
          }}
        />
      ) : null}

      {mine.length > 0 ? (
        <section aria-labelledby="mine-heading" className="space-y-3">
          <div id="mine-heading">
            <SectionHeading title="Published by you" count={mine.length} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mine.map((workflow) => (
              <WorkflowCard
                key={workflow.id}
                workflow={workflow}
                importing={importing === workflow.id}
                onUse={() => use(workflow)}
                onDelete={() => deleteWorkflow(workflow.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="bundled-heading" className="space-y-3">
        <div id="bundled-heading">
          <SectionHeading title="Included with Morrow" count={bundled.length} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {bundled.map((workflow) => (
            <WorkflowCard
              key={workflow.id}
              workflow={workflow}
              importing={importing === workflow.id}
              onUse={() => use(workflow)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function WorkflowCard({
  workflow,
  importing,
  onUse,
  onDelete,
}: {
  workflow: Workflow;
  importing: boolean;
  onUse: () => void;
  onDelete?: () => void;
}) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-line bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="accent">{workflow.category}</Badge>
        <span className="font-mono text-[10.5px] font-bold text-ink-muted">
          {workflow.steps.length} {workflow.steps.length === 1 ? "STEP" : "STEPS"}
        </span>
      </div>

      <h3 className="mt-3 text-base font-bold tracking-tight text-ink">
        {workflow.title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
        {workflow.description}
      </p>

      <ol className="mt-4 space-y-1.5">
        {workflow.steps.map((step, index) => (
          <li key={index} className="flex gap-2.5 text-sm text-ink-soft">
            <span className="text-ink-muted tabular-nums">{index + 1}.</span>
            <span>
              {step.title}
              {step.note ? (
                <span className="block text-xs text-ink-muted">{step.note}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <span className="mr-auto text-xs font-semibold text-ink-muted">
          By {workflow.author}
        </span>
        <Button variant="primary" size="sm" loading={importing} onClick={onUse}>
          Use this workflow
          <span className="sr-only"> — {workflow.title}</span>
        </Button>
        {onDelete ? (
          <Button variant="ghost" size="sm" onClick={onDelete}>
            Delete
            <span className="sr-only"> {workflow.title}</span>
          </Button>
        ) : null}
      </div>
    </article>
  );
}

/** Minimal publish form: title, description and one step per line. */
function WorkflowComposer({
  onCancel,
  onPublish,
}: {
  onCancel: () => void;
  onPublish: (workflow: Workflow) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [stepsText, setStepsText] = useState("");
  const [saving, setSaving] = useState(false);

  const steps = stepsText
    .split("\n")
    .map((line) => line.replace(/^[-*\d.\s]+/, "").trim())
    .filter((line) => line.length > 0);

  const valid = title.trim().length > 0 && steps.length > 0;

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid) return;
        setSaving(true);
        try {
          await onPublish({
            id: newWorkflowId(),
            title: title.trim(),
            description: description.trim() || "A workflow you published.",
            category: "Published",
            author: "You",
            createdAt: new Date().toISOString(),
            builtIn: false,
            steps: steps.map((step) => ({ title: step })),
          });
        } finally {
          setSaving(false);
        }
      }}
      className="space-y-4 rounded-lg border border-line bg-card p-5"
    >
      <h2 className="text-sm font-medium text-ink">Publish a workflow</h2>

      <div>
        <label htmlFor="wf-title" className="mb-1.5 block text-sm text-ink-soft">
          Title
        </label>
        <input
          id="wf-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
          className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
        />
      </div>

      <div>
        <label htmlFor="wf-desc" className="mb-1.5 block text-sm text-ink-soft">
          Description <span className="text-ink-muted">(optional)</span>
        </label>
        <input
          id="wf-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={240}
          className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
        />
      </div>

      <div>
        <label htmlFor="wf-steps" className="mb-1.5 block text-sm text-ink-soft">
          Steps
        </label>
        <textarea
          id="wf-steps"
          value={stepsText}
          onChange={(e) => setStepsText(e.target.value)}
          rows={6}
          placeholder={"One step per line\nSend proposal\nCollect deposit"}
          aria-describedby="wf-steps-hint"
          className="w-full resize-y rounded-md border border-line bg-surface p-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
        />
        <p id="wf-steps-hint" className="mt-1.5 text-xs text-ink-muted">
          One step per line. {steps.length}{" "}
          {steps.length === 1 ? "step" : "steps"} detected.
        </p>
      </div>

      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={!valid} loading={saving}>
          Publish
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
