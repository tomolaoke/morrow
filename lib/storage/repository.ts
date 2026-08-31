/**
 * Persistence boundary.
 *
 * The UI depends on this interface, never on IndexedDB or any other store.
 * Swapping in a server-backed implementation (MongoDB via an HTTP repository)
 * is a new file implementing this contract, not a UI change.
 */

import type {
  ChatMessage,
  Commitment,
  Source,
  Workflow,
} from "@/lib/domain/types";

export type WorkspaceSnapshot = {
  sources: Source[];
  commitments: Commitment[];
  workflows: Workflow[];
  messages: ChatMessage[];
};

export type ThemePreference = "light" | "dark" | "system";

export type Preferences = {
  /** Whether the user has dismissed the first-run guidance. */
  onboarded: boolean;
  /** Whether demo data is currently loaded, so we can offer to clear it. */
  demoLoaded: boolean;
  reduceMotion: boolean;
  /** Display currency for app chrome. Never converts a source's own amount. */
  currency: string;
  /** "system" follows prefers-color-scheme until the user picks explicitly. */
  theme: ThemePreference;
};

export const DEFAULT_PREFERENCES: Preferences = {
  onboarded: false,
  demoLoaded: false,
  reduceMotion: false,
  currency: "USD",
  theme: "system",
};

export interface WorkspaceRepository {
  /** Loads everything needed to render the app. */
  load(): Promise<WorkspaceSnapshot>;

  saveSource(source: Source): Promise<void>;
  deleteSource(id: string): Promise<void>;

  saveCommitments(commitments: Commitment[]): Promise<void>;
  saveCommitment(commitment: Commitment): Promise<void>;
  deleteCommitmentsForSource(sourceId: string): Promise<void>;

  saveWorkflow(workflow: Workflow): Promise<void>;
  deleteWorkflow(id: string): Promise<void>;

  saveMessages(messages: ChatMessage[]): Promise<void>;
  clearMessages(): Promise<void>;

  getPreferences(): Promise<Preferences>;
  savePreferences(preferences: Preferences): Promise<void>;

  /** Removes all user data. Used by Settings -> Reset workspace. */
  clearAll(): Promise<void>;
}

/** Thrown when persistence fails, so the UI can say data was not saved. */
export class PersistenceError extends Error {
  readonly cause?: unknown;

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "PersistenceError";
    this.cause = cause;
  }
}
