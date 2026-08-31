/**
 * Repository selection.
 *
 * Chooses the best available persistence for the current environment and
 * reports whether workspace data will actually survive a reload, so the UI
 * can be honest about it instead of silently losing the user's work.
 */

import { IndexedDbRepository, isIndexedDbAvailable } from "./indexeddb";
import { MemoryRepository } from "./memory";
import type { WorkspaceRepository } from "./repository";

export type StorageMode = "indexeddb" | "memory";

export type StorageSelection = {
  repository: WorkspaceRepository;
  mode: StorageMode;
  /** False when data is held in memory only and will be lost on reload. */
  durable: boolean;
};

let selection: StorageSelection | null = null;

export function getRepository(): StorageSelection {
  if (selection) return selection;

  selection = isIndexedDbAvailable()
    ? { repository: new IndexedDbRepository(), mode: "indexeddb", durable: true }
    : { repository: new MemoryRepository(), mode: "memory", durable: false };

  return selection;
}

/** Test seam: forces a specific repository. */
export function setRepositoryForTesting(
  repository: WorkspaceRepository,
  mode: StorageMode = "memory",
): void {
  selection = { repository, mode, durable: mode === "indexeddb" };
}

export function resetRepositorySelection(): void {
  selection = null;
}

export * from "./repository";
