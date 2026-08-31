"use client";

/**
 * The workspace React context, split out from workspace-provider.tsx.
 *
 * Why this file exists at all: a component that only needs to *read* the
 * context (like ThemeQuickToggle, which renders on the public landing page
 * with no WorkspaceProvider ancestor) used to import WorkspaceContext
 * straight from workspace-provider.tsx. Because bundlers can't tree-shake a
 * named export away from the rest of a module's top-level code, that pulled
 * the entire provider — idb, the whole domain layer, storage/indexeddb —
 * into the landing page bundle for a value that would just resolve to null
 * there. A real Lighthouse run caught it: unused-javascript flagged ~150KB
 * of dead weight on the one page in the app with no business loading it.
 *
 * This file has no dependency heavier than React and type-only imports
 * (erased at compile time), so importing it costs nothing.
 */

import { createContext } from "react";
import type { Workspace } from "@/lib/domain/queries";
import type { CreateSourceInput } from "@/lib/domain/sources";
import type { ChatMessage, Source, Workflow } from "@/lib/domain/types";
import type { Preferences, StorageMode } from "@/lib/storage";

type LoadStatus = "loading" | "ready" | "error";

export type WorkspaceContextValue = {
  status: LoadStatus;
  workspace: Workspace;
  workflows: Workflow[];
  messages: ChatMessage[];
  preferences: Preferences;
  storageMode: StorageMode;
  /** False when data lives in memory only and will not survive a reload. */
  durable: boolean;
  /** Set when a write failed, so the UI can warn that data was not saved. */
  persistenceError: string | null;
  dismissPersistenceError: () => void;

  addSource: (input: Omit<CreateSourceInput, "now">) => Promise<Source>;
  analyzeSource: (sourceId: string) => Promise<void>;
  deleteSource: (sourceId: string) => Promise<void>;
  /** Ids of sources currently being analyzed. */
  analyzingIds: ReadonlySet<string>;

  completeCommitment: (id: string) => Promise<void>;
  reopenCommitment: (id: string) => Promise<void>;
  snoozeCommitment: (id: string, days: number) => Promise<void>;
  dismissCommitment: (id: string) => Promise<void>;

  setMessages: (updater: (previous: ChatMessage[]) => ChatMessage[]) => void;
  persistMessages: (messages: ChatMessage[]) => Promise<void>;
  clearMessages: () => Promise<void>;

  importWorkflow: (workflow: Workflow) => Promise<Source>;
  publishWorkflow: (workflow: Workflow) => Promise<void>;
  deleteWorkflow: (id: string) => Promise<void>;

  loadDemoWorkspace: () => Promise<void>;
  resetWorkspace: () => Promise<void>;
  setPreferences: (next: Partial<Preferences>) => Promise<void>;
};

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
