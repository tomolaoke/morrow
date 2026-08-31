"use client";

import { useId, useState } from "react";
import { AccountStatus } from "@/components/auth/account-status";
import { Button } from "@/components/ui/button";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { CURRENCY_LABELS, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { isCloudConfigured } from "@/lib/supabase/client";
import { getWorkspaceStats } from "@/lib/domain/queries";

/**
 * Kept as a plain constant rather than importing package.json: a JSON import
 * would bundle the whole dependency list into the client, for one string.
 * Update by hand alongside package.json's own version.
 */
const APP_VERSION = "0.1.0";

/**
 * A settings category, rendered as its own card.
 *
 * Every category on this page maps to something the app actually does —
 * nothing is listed because a settings page "should" have it. Categories a
 * generic spec might suggest but Morrow has no real control for (a user
 * profile, AI behaviour tuning, a manual timezone picker) are either folded
 * into an honest note under Regional, or left out entirely rather than faked.
 */
function SettingsCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="space-y-3 rounded-xl border border-line bg-card p-5"
    >
      <h2 id={id} className="text-sm font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const {
    workspace,
    workflows,
    messages,
    storageMode,
    durable,
    preferences,
    setPreferences,
    loadDemoWorkspace,
    resetWorkspace,
  } = useWorkspace();

  const [busy, setBusy] = useState<null | "demo" | "reset" | "export">(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const currencyFieldId = useId();

  const stats = getWorkspaceStats(workspace);

  /** Exports the workspace as JSON — the user's data stays theirs. */
  function exportWorkspace() {
    setBusy("export");
    try {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              sources: workspace.sources,
              commitments: workspace.commitments,
              workflows: workflows.filter((w) => !w.builtIn),
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `morrow-workspace-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Settings"
        title="Your workspace"
        description={
          isCloudConfigured()
            ? "Sign in to sync your workspace across devices, or keep using Morrow locally in this browser."
            : "Morrow keeps everything in this browser. There is no account, and nothing is stored on a server."
        }
      />

      <AccountStatus />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading title="Appearance" />
            <SettingsCard id="appearance-heading" title="Theme">
              <p className="text-sm leading-relaxed text-ink-muted">
                Light and dark themes are both fully supported. System follows
                your device automatically.
              </p>
              <ThemeToggle />
            </SettingsCard>
          </div>

          <div className="space-y-3">
            <SectionHeading title="Regional" />
            <SettingsCard id="currency-heading" title="Currency">
              <p className="text-sm leading-relaxed text-ink-muted">
                Morrow is used worldwide, so nothing defaults to a specific
                country&rsquo;s currency. This sets the default Morrow assumes
                for its own screens — it never converts an amount a document
                actually stated. A commitment extracted from a source always
                displays in the currency that document used.
              </p>
              <div className="flex items-center gap-2">
                <label htmlFor={currencyFieldId} className="sr-only">
                  Preferred currency
                </label>
                <select
                  id={currencyFieldId}
                  value={preferences.currency}
                  onChange={(e) => void setPreferences({ currency: e.target.value })}
                  className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent"
                >
                  {SUPPORTED_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code} — {CURRENCY_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>
            </SettingsCard>

            <SettingsCard id="locale-heading" title="Dates and formatting">
              <p className="text-sm leading-relaxed text-ink-muted">
                Dates, numbers and relative times (&ldquo;in 3 days&rdquo;,
                &ldquo;2 days overdue&rdquo;) follow your browser&rsquo;s own
                language and timezone settings automatically — there is no
                separate locale or timezone picker to keep in sync, and none
                is needed.
              </p>
            </SettingsCard>
          </div>

          <div className="space-y-3">
            <SectionHeading title="Privacy" />
            <SettingsCard id="privacy-heading" title="What leaves this browser">
              <p className="text-sm leading-relaxed text-ink-muted">
                When you analyze a source or ask a question, that text is sent
                to Groq&rsquo;s API to be processed, and Morrow&rsquo;s own
                server keeps no copy of it. Nothing else about your workspace
                — sources, actions, conversations — ever leaves this browser.
                There is no account, no tracking, and no analytics.
              </p>
            </SettingsCard>
          </div>

          <div className="space-y-3">
            <SectionHeading title="About" />
            <SettingsCard id="about-heading" title="Morrow">
              <p className="text-sm leading-relaxed text-ink-muted">
                Turn information into action. Version {APP_VERSION}, a
                local-first capstone build — see the README for architecture
                and limitations.
              </p>
            </SettingsCard>
          </div>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <SectionHeading title="Data" />
            <div className="rounded-xl bg-panel p-5 text-panel-ink">
              <p className="font-mono text-[10.5px] font-bold tracking-widest text-panel-ink/60 uppercase">
                Where your data lives
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <Stat label="Sources" value={stats.sources} />
                <Stat label="Actions" value={workspace.commitments.length} />
                <Stat label="Completed" value={stats.completed} />
                <Stat label="Chat messages" value={messages.length} />
              </dl>
              <p className="mt-4 text-[13px] leading-relaxed text-panel-ink/70">
                {durable
                  ? `Stored in this browser using ${storageMode === "indexeddb" ? "IndexedDB" : "memory"}. Clearing your browser data removes it. Nothing syncs between devices.`
                  : "This browser will not let Morrow store data, so your workspace exists only until you close the tab."}
              </p>
            </div>

            <SettingsCard id="demo-heading" title="Demo workspace">
              {preferences.demoLoaded ? (
                <Notice>
                  Demo data is loaded. The five demo documents are fictional
                  and labelled as such. Resetting the workspace below removes
                  them along with everything else.
                </Notice>
              ) : (
                <p className="text-sm leading-relaxed text-ink-muted">
                  Loads five clearly-labelled fictional documents — a bill, an
                  employment offer, an interview invitation, a renewal notice
                  and an invoice — with their analyses already computed, so
                  Morrow is explorable without an API key.
                </p>
              )}

              <Button
                loading={busy === "demo"}
                onClick={async () => {
                  setBusy("demo");
                  try {
                    await loadDemoWorkspace();
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {preferences.demoLoaded
                  ? "Load demo data again"
                  : "Load demo workspace"}
              </Button>
            </SettingsCard>

            <SettingsCard id="export-heading" title="Export">
              <p className="text-sm leading-relaxed text-ink-muted">
                Download everything as JSON. Re-importing is not built yet, so
                treat this as a backup and a way to take your data elsewhere.
              </p>
              <Button
                loading={busy === "export"}
                onClick={exportWorkspace}
                disabled={workspace.sources.length === 0}
              >
                Export workspace as JSON
              </Button>
            </SettingsCard>
          </div>

          <section
            aria-labelledby="reset-heading"
            className="space-y-3 rounded-xl border border-danger/30 bg-danger-wash/40 p-5"
          >
            <h2 id="reset-heading" className="text-sm font-bold text-ink">
              Reset workspace
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              Deletes every source, action, workflow and message in this
              browser. This cannot be undone. Export first if you want a copy.
            </p>

            <div className="flex flex-wrap gap-2">
              {confirmingReset ? (
                <>
                  <Button
                    variant="danger"
                    loading={busy === "reset"}
                    onClick={async () => {
                      setBusy("reset");
                      try {
                        await resetWorkspace();
                        setConfirmingReset(false);
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Yes, delete everything
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmingReset(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button variant="danger" onClick={() => setConfirmingReset(true)}>
                  Reset workspace
                </Button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-white/[0.06] px-3 py-2.5">
      <dt className="text-[11px] text-panel-ink/55">{label}</dt>
      <dd className="mt-0.5 font-mono text-lg font-bold text-panel-ink tabular-nums">
        {value}
      </dd>
    </div>
  );
}
