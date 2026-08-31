"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import { selectChatContext, type ChatIntent } from "@/lib/ai/context";
import { ApiError, streamChat } from "@/lib/api/client";
import type { ChatMessage, ChatReference } from "@/lib/domain/types";
import { newMessageId } from "@/lib/utils/id";

/**
 * Chat lifecycle.
 *
 * `thinking` covers the wait before the first token; `streaming` begins the
 * moment one arrives. Separating them is what makes the first-token transition
 * visible instead of a single undifferentiated spinner.
 */
export type ChatStatus = "idle" | "thinking" | "streaming" | "error";

export type UseMorrowChat = {
  messages: ChatMessage[];
  status: ChatStatus;
  error: string | null;
  /** Which selection rule fired for the last question, for transparency. */
  lastIntent: ChatIntent | null;
  send: (content: string) => Promise<void>;
  stop: () => void;
  retry: () => Promise<void>;
  clear: () => Promise<void>;
  canSend: boolean;
};

/** Turns sent as history. The system prompt and context are added server-side. */
const MAX_HISTORY_TURNS = 10;

export function useMorrowChat(focusedSourceId?: string): UseMorrowChat {
  const { messages, setMessages, persistMessages, clearMessages, workspace } =
    useWorkspace();

  const [status, setStatus] = useState<ChatStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastIntent, setLastIntent] = useState<ChatIntent | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastQuestionRef = useRef<string | null>(null);
  // Kept in a ref so the token callback never reads a stale closure value.
  const accumulatedRef = useRef("");

  // Abort any in-flight stream if the user navigates away mid-generation.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const run = useCallback(
    async (question: string, history: ChatMessage[]) => {
      const controller = new AbortController();
      abortRef.current = controller;
      accumulatedRef.current = "";

      setStatus("thinking");
      setError(null);

      // Context selection happens here, on the client, because the workspace
      // lives in this browser. Only the selected slice is transmitted.
      const { payload, intent } = selectChatContext({
        workspace,
        question,
        focusedSourceId,
      });
      setLastIntent(intent);

      const references: ChatReference[] = [
        ...payload.commitments.slice(0, 4).map((c) => ({
          kind: "commitment" as const,
          id: c.id,
          label: c.title,
        })),
        ...payload.sources.slice(0, 3).map((s) => ({
          kind: "source" as const,
          id: s.id,
          label: s.title,
        })),
      ];

      const assistantId = newMessageId();
      let started = false;

      const upsertAssistant = (patch: Partial<ChatMessage>) => {
        setMessages((previous) => {
          const index = previous.findIndex((m) => m.id === assistantId);
          if (index === -1) {
            return [
              ...previous,
              {
                id: assistantId,
                role: "assistant",
                content: accumulatedRef.current,
                createdAt: new Date().toISOString(),
                references,
                ...patch,
              },
            ];
          }
          const next = [...previous];
          next[index] = { ...next[index], content: accumulatedRef.current, ...patch };
          return next;
        });
      };

      try {
        await streamChat({
          messages: history.slice(-MAX_HISTORY_TURNS).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          context: payload,
          signal: controller.signal,
          onToken: (delta) => {
            accumulatedRef.current += delta;
            if (!started) {
              started = true;
              setStatus("streaming");
            }
            upsertAssistant({});
          },
        });

        // A 200 with no tokens is a real outcome the user needs explaining.
        if (accumulatedRef.current.trim().length === 0) {
          setStatus("error");
          setError(
            "Morrow returned an empty answer. Your message was kept — try asking again, or rephrase the question.",
          );
          return;
        }

        upsertAssistant({});

        // Persist before reporting idle, so "the composer is ready again"
        // also means "this turn is durable". Otherwise navigating away the
        // instant a reply finishes can outrace the write and lose it.
        await persistMessages([
          {
            id: assistantId,
            role: "assistant",
            content: accumulatedRef.current,
            createdAt: new Date().toISOString(),
            references,
          },
        ]);

        setStatus("idle");
      } catch (caught) {
        const aborted =
          controller.signal.aborted ||
          (caught instanceof DOMException && caught.name === "AbortError");

        if (aborted) {
          // Stop is not a failure. Whatever streamed is a real partial answer
          // and stays in the transcript, flagged as stopped.
          if (accumulatedRef.current.trim().length > 0) {
            upsertAssistant({ stopped: true });
            // Same ordering as the success path: durable before idle.
            await persistMessages([
              {
                id: assistantId,
                role: "assistant",
                content: accumulatedRef.current,
                createdAt: new Date().toISOString(),
                stopped: true,
                references,
              },
            ]);
          }
          setStatus("idle");
          return;
        }

        const message =
          caught instanceof ApiError
            ? caught.message
            : "Morrow could not answer. Your message was kept — try again.";

        // Partial text before a mid-stream failure is still worth keeping.
        if (accumulatedRef.current.trim().length > 0) {
          upsertAssistant({ error: message });
        }
        setStatus("error");
        setError(message);
      } finally {
        abortRef.current = null;
      }
    },
    [focusedSourceId, persistMessages, setMessages, workspace],
  );

  const send = useCallback(
    async (content: string) => {
      const question = content.trim();
      if (question.length === 0 || status === "thinking" || status === "streaming") {
        return;
      }

      const userMessage: ChatMessage = {
        id: newMessageId(),
        role: "user",
        content: question,
        createdAt: new Date().toISOString(),
      };

      lastQuestionRef.current = question;

      // Snapshot the history that this turn should see, before appending.
      const history = [...messages, userMessage];
      setMessages((previous) => [...previous, userMessage]);
      await persistMessages([userMessage]);

      await run(question, history);
    },
    [messages, persistMessages, run, setMessages, status],
  );

  /**
   * Re-asks the last question.
   *
   * The failed assistant turn is dropped first so a retry does not leave two
   * answers to the same question in the transcript.
   */
  const retry = useCallback(async () => {
    const question = lastQuestionRef.current;
    if (!question || status === "thinking" || status === "streaming") return;

    const last = messages[messages.length - 1];
    const history = last?.role === "assistant" ? messages.slice(0, -1) : messages;

    setMessages(() => history);
    await run(question, history);
  }, [messages, run, setMessages, status]);

  const clear = useCallback(async () => {
    stop();
    setStatus("idle");
    setError(null);
    setLastIntent(null);
    lastQuestionRef.current = null;
    await clearMessages();
  }, [clearMessages, stop]);

  return {
    messages,
    status,
    error,
    lastIntent,
    send,
    stop,
    retry,
    clear,
    canSend: status === "idle" || status === "error",
  };
}
