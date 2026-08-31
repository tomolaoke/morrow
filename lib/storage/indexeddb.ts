/**
 * IndexedDB implementation of WorkspaceRepository.
 *
 * IndexedDB rather than localStorage because source documents can be tens of
 * kilobytes each, writes are async (so they never block rendering), and the
 * 5MB localStorage ceiling would be reachable in normal use.
 */

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  ChatMessage,
  Commitment,
  Source,
  Workflow,
} from "@/lib/domain/types";
import {
  DEFAULT_PREFERENCES,
  PersistenceError,
  type Preferences,
  type WorkspaceRepository,
  type WorkspaceSnapshot,
} from "./repository";

const DB_NAME = "morrow";
const DB_VERSION = 1;

const PREFERENCES_KEY = "preferences";

interface MorrowDB extends DBSchema {
  sources: { key: string; value: Source };
  commitments: { key: string; value: Commitment; indexes: { sourceId: string } };
  workflows: { key: string; value: Workflow };
  messages: { key: string; value: ChatMessage };
  meta: { key: string; value: unknown };
}

let dbPromise: Promise<IDBPDatabase<MorrowDB>> | null = null;

function getDb(): Promise<IDBPDatabase<MorrowDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MorrowDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore("sources", { keyPath: "id" });

        const commitments = db.createObjectStore("commitments", {
          keyPath: "id",
        });
        // Lets us delete a source's commitments without scanning everything.
        commitments.createIndex("sourceId", "sourceId");

        db.createObjectStore("workflows", { keyPath: "id" });
        db.createObjectStore("messages", { keyPath: "id" });
        db.createObjectStore("meta");
      },
    });
  }
  return dbPromise;
}

/** Wraps a store operation so callers always get a PersistenceError. */
async function guard<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new PersistenceError(`Could not ${operation}`, error);
  }
}

export class IndexedDbRepository implements WorkspaceRepository {
  async load(): Promise<WorkspaceSnapshot> {
    return guard("load your workspace", async () => {
      const db = await getDb();
      const [sources, commitments, workflows, messages] = await Promise.all([
        db.getAll("sources"),
        db.getAll("commitments"),
        db.getAll("workflows"),
        db.getAll("messages"),
      ]);

      return {
        sources,
        commitments,
        workflows,
        // Messages are keyed by id but must render in creation order.
        messages: messages.sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt),
        ),
      };
    });
  }

  async saveSource(source: Source): Promise<void> {
    return guard("save this source", async () => {
      const db = await getDb();
      await db.put("sources", source);
    });
  }

  async deleteSource(id: string): Promise<void> {
    return guard("delete this source", async () => {
      const db = await getDb();
      await db.delete("sources", id);
    });
  }

  async saveCommitment(commitment: Commitment): Promise<void> {
    return guard("save this action", async () => {
      const db = await getDb();
      await db.put("commitments", commitment);
    });
  }

  async saveCommitments(commitments: Commitment[]): Promise<void> {
    if (commitments.length === 0) return;
    return guard("save these actions", async () => {
      const db = await getDb();
      // One transaction so a partial batch can never be persisted.
      const tx = db.transaction("commitments", "readwrite");
      await Promise.all([
        ...commitments.map((c) => tx.store.put(c)),
        tx.done,
      ]);
    });
  }

  async deleteCommitmentsForSource(sourceId: string): Promise<void> {
    return guard("delete these actions", async () => {
      const db = await getDb();
      const tx = db.transaction("commitments", "readwrite");
      const keys = await tx.store.index("sourceId").getAllKeys(sourceId);
      await Promise.all([...keys.map((key) => tx.store.delete(key)), tx.done]);
    });
  }

  async saveWorkflow(workflow: Workflow): Promise<void> {
    return guard("save this workflow", async () => {
      const db = await getDb();
      await db.put("workflows", workflow);
    });
  }

  async deleteWorkflow(id: string): Promise<void> {
    return guard("delete this workflow", async () => {
      const db = await getDb();
      await db.delete("workflows", id);
    });
  }

  async saveMessages(messages: ChatMessage[]): Promise<void> {
    if (messages.length === 0) return;
    return guard("save this conversation", async () => {
      const db = await getDb();
      const tx = db.transaction("messages", "readwrite");
      await Promise.all([...messages.map((m) => tx.store.put(m)), tx.done]);
    });
  }

  async clearMessages(): Promise<void> {
    return guard("clear this conversation", async () => {
      const db = await getDb();
      await db.clear("messages");
    });
  }

  async getPreferences(): Promise<Preferences> {
    return guard("read your preferences", async () => {
      const db = await getDb();
      const stored = (await db.get("meta", PREFERENCES_KEY)) as
        | Partial<Preferences>
        | undefined;
      // Merged with defaults so a new preference added later cannot break
      // a workspace saved by an older build.
      return { ...DEFAULT_PREFERENCES, ...(stored ?? {}) };
    });
  }

  async savePreferences(preferences: Preferences): Promise<void> {
    return guard("save your preferences", async () => {
      const db = await getDb();
      await db.put("meta", preferences, PREFERENCES_KEY);
    });
  }

  async clearAll(): Promise<void> {
    return guard("reset your workspace", async () => {
      const db = await getDb();
      await Promise.all([
        db.clear("sources"),
        db.clear("commitments"),
        db.clear("workflows"),
        db.clear("messages"),
        db.clear("meta"),
      ]);
    });
  }
}

/** True when the browser can actually provide IndexedDB. */
export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined";
  } catch {
    // Some privacy modes throw on access rather than returning undefined.
    return false;
  }
}
