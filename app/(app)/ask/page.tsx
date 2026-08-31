"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMorrowChat } from "@/components/ai/use-morrow-chat";
import { Button } from "@/components/ui/button";
import { CopyIcon, RetryIcon, SendIcon, StopIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/states";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { INTENT_LABELS } from "@/lib/ai/context";
import { SUGGESTED_PROMPTS } from "@/lib/ai/prompts/chat-system";
import { isWorkspaceEmpty } from "@/lib/domain/queries";
import type { ChatMessage } from "@/lib/domain/types";
import { cn } from "@/lib/utils/cn";

export default function AskPage() {
  const { workspace } = useWorkspace();
  const { messages, status, error, lastIntent, send, stop, retry, clear, canSend } =
    useMorrowChat();

  const [draft, setDraft] = useState("");
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const busy = status === "thinking" || status === "streaming";
  const empty = isWorkspaceEmpty(workspace);

  // Follow the stream, but only when the browser has not been asked to
  // reduce motion — an auto-scrolling page is disorienting otherwise.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    transcriptEndRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, status]);

  async function submit(text: string) {
    if (!canSend || text.trim().length === 0) return;
    setDraft("");
    await send(text);
    // Return focus so a keyboard user can immediately ask a follow-up.
    composerRef.current?.focus();
  }

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col gap-6">
      <PageHeader
        eyebrow="Ask Morrow"
        title="Ask about your workspace"
        description="Talk to Morrow the way you would talk to an assistant. It knows your sources and actions and grounds every workspace fact in them — it can also hold an ordinary conversation. It can read your workspace, but it cannot change it."
        action={
          messages.length > 0 ? (
            <Button size="sm" variant="ghost" onClick={clear}>
              Clear conversation
            </Button>
          ) : null
        }
      />

      {empty ? (
        <div className="rounded-lg border border-line bg-elevated p-5 text-sm leading-relaxed text-ink-muted">
          Your workspace is empty, so Morrow has nothing to answer from yet.{" "}
          <Link href="/inbox" className="text-accent-soft underline underline-offset-2">
            Add something in the Inbox
          </Link>{" "}
          first.
        </div>
      ) : null}

      <div className="relative flex-1 overflow-hidden rounded-2xl bg-panel p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:16px_16px]"
        />
        <div className="relative mb-4 flex items-center gap-2 font-mono text-[10.5px] font-bold tracking-widest text-panel-ink/60 uppercase">
          <span className="size-2.5 rounded-[3px] bg-accent" />
          Morrow AI &middot; grounded in your workspace
        </div>

        <div
          className="relative space-y-4"
          role="log"
          aria-live="polite"
          aria-label="Conversation with Morrow"
        >
          {messages.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.05] p-5">
              <h2 className="text-sm font-semibold text-panel-ink">Try asking</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <li key={prompt}>
                    <button
                      type="button"
                      disabled={!canSend}
                      onClick={() => submit(prompt)}
                      className="min-h-11 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-sm text-panel-ink/80 transition-colors hover:border-white/25 hover:text-panel-ink disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))
          )}

          {status === "thinking" ? <ThinkingIndicator intent={lastIntent} /> : null}

          <div ref={transcriptEndRef} />
        </div>
      </div>

      {status === "error" && error ? (
        <ErrorState
          title="Morrow could not answer"
          what={error}
          dataStatus="Your question and the rest of the conversation were kept."
          next="Retry the same question, or rephrase it."
          action={
            <Button variant="primary" size="sm" onClick={retry}>
              <RetryIcon className="size-3.5" />
              Retry
            </Button>
          }
        />
      ) : null}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(draft);
        }}
        className="sticky bottom-0 -mx-4 border-t border-line bg-canvas/95 px-4 py-4 backdrop-blur sm:-mx-6 sm:px-6"
      >
        <label htmlFor="composer" className="sr-only">
          Ask Morrow a question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="composer"
            ref={composerRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter sends; Shift+Enter is a newline, as in every chat app.
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit(draft);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="What needs my attention today?"
            className="max-h-40 min-h-11 flex-1 resize-y rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
          />

          {busy ? (
            <Button
              variant="secondary"
              size="lg"
              onClick={stop}
              className="shrink-0"
            >
              <StopIcon className="size-3.5" />
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={draft.trim().length === 0}
              className="shrink-0"
            >
              <SendIcon className="size-4" />
              <span className="sr-only sm:not-sr-only">Send</span>
            </Button>
          )}
        </div>

        <p className="mt-2 text-xs text-ink-muted">
          Morrow reads your workspace to answer. It cannot complete, snooze or
          create actions — use the buttons on an action card for that.
        </p>
      </form>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied; the text is selectable regardless.
    }
  }

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-xl rounded-br-sm bg-accent px-4 py-2.5 text-sm leading-relaxed text-white">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <article className="max-w-[94%] rounded-xl rounded-bl-sm border border-white/10 bg-white/[0.05] p-4">
      <div className="text-sm leading-relaxed whitespace-pre-wrap text-panel-ink/90">
        {message.content}
        {/* A caret only while this message is the one being written. */}
      </div>

      {message.stopped ? (
        <p className="mt-3 text-xs text-panel-ink/55">
          You stopped this response. What you see above is the part Morrow had
          already written, and it has been kept.
        </p>
      ) : null}

      {message.error ? (
        <p className="mt-3 text-xs text-danger">
          {message.error} The partial answer above was preserved.
        </p>
      ) : null}

      {message.references && message.references.length > 0 ? (
        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="font-mono text-[10.5px] font-bold tracking-wide text-panel-ink/55 uppercase">
            Answered using
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {message.references.map((reference) => (
              <li key={`${reference.kind}-${reference.id}`}>
                {reference.kind === "source" ? (
                  <Link href={`/sources/${reference.id}`}>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-bold text-accent2">
                      <span className="size-1.5 rounded-full bg-accent2" />
                      {reference.label}
                    </span>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-[10.5px] font-bold text-panel-ink/70">
                    {reference.label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs text-panel-ink/55 transition-colors hover:bg-white/10 hover:text-panel-ink/85"
        >
          <CopyIcon className="size-3.5" />
          {copied ? "Copied" : "Copy"}
          <span className="sr-only"> this response</span>
        </button>
      </div>
    </article>
  );
}

/** Shown only before the first token; replaced the moment streaming starts. */
function ThinkingIndicator({ intent }: { intent: string | null }) {
  const label =
    intent && intent in INTENT_LABELS
      ? INTENT_LABELS[intent as keyof typeof INTENT_LABELS]
      : null;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-3">
      <span className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn("size-1.5 rounded-full bg-accent animate-pulse-soft")}
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </span>
      <p className="text-sm text-panel-ink/70">
        {label ? `Morrow is reading ${label}…` : "Morrow is thinking…"}
      </p>
    </div>
  );
}
