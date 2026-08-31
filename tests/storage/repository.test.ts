import { beforeEach, describe, expect, it } from "vitest";
import { IndexedDbRepository } from "@/lib/storage/indexeddb";
import { MemoryRepository } from "@/lib/storage/memory";
import type { WorkspaceRepository } from "@/lib/storage/repository";
import type { ChatMessage, Commitment, Source } from "@/lib/domain/types";

const NOW = "2026-08-29T14:00:00.000Z";

function source(id: string): Source {
  return {
    id,
    title: `Source ${id}`,
    kind: "text",
    content: "some content",
    charCount: 12,
    createdAt: NOW,
    analysis: { status: "not_analyzed" },
  };
}

function commitment(id: string, sourceId: string): Commitment {
  return {
    id,
    sourceId,
    title: `Commitment ${id}`,
    type: "task",
    priority: "medium",
    confidence: 0.7,
    evidence: [],
    status: "open",
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function message(id: string, createdAt: string): ChatMessage {
  return { id, role: "user", content: `Message ${id}`, createdAt };
}

/**
 * Both implementations are held to the same contract.
 *
 * The IndexedDB case runs against fake-indexeddb, so transactions, indexes
 * and key handling behave as they do in a browser.
 */
const implementations: Array<[string, () => WorkspaceRepository]> = [
  ["MemoryRepository", () => new MemoryRepository()],
  ["IndexedDbRepository", () => new IndexedDbRepository()],
];

describe.each(implementations)("%s", (_name, create) => {
  let repository: WorkspaceRepository;

  beforeEach(async () => {
    repository = create();
    await repository.clearAll();
  });

  it("starts empty", async () => {
    const snapshot = await repository.load();
    expect(snapshot.sources).toEqual([]);
    expect(snapshot.commitments).toEqual([]);
  });

  it("round-trips a source", async () => {
    await repository.saveSource(source("s1"));
    const snapshot = await repository.load();

    expect(snapshot.sources).toHaveLength(1);
    expect(snapshot.sources[0].title).toBe("Source s1");
  });

  it("overwrites a source with the same id rather than duplicating it", async () => {
    await repository.saveSource(source("s1"));
    await repository.saveSource({ ...source("s1"), title: "Renamed" });

    const snapshot = await repository.load();
    expect(snapshot.sources).toHaveLength(1);
    expect(snapshot.sources[0].title).toBe("Renamed");
  });

  it("saves a batch of commitments atomically", async () => {
    await repository.saveCommitments([
      commitment("c1", "s1"),
      commitment("c2", "s1"),
    ]);

    const snapshot = await repository.load();
    expect(snapshot.commitments).toHaveLength(2);
  });

  it("tolerates an empty batch", async () => {
    await expect(repository.saveCommitments([])).resolves.toBeUndefined();
  });

  it("deletes only the commitments belonging to one source", async () => {
    await repository.saveCommitments([
      commitment("c1", "s1"),
      commitment("c2", "s1"),
      commitment("c3", "s2"),
    ]);

    await repository.deleteCommitmentsForSource("s1");

    const snapshot = await repository.load();
    expect(snapshot.commitments.map((c) => c.id)).toEqual(["c3"]);
  });

  it("returns messages in creation order regardless of insert order", async () => {
    await repository.saveMessages([
      message("m2", "2026-08-29T14:05:00.000Z"),
      message("m1", "2026-08-29T14:00:00.000Z"),
    ]);

    const snapshot = await repository.load();
    expect(snapshot.messages.map((m) => m.id)).toEqual(["m1", "m2"]);
  });

  it("clears messages without touching sources", async () => {
    await repository.saveSource(source("s1"));
    await repository.saveMessages([message("m1", NOW)]);

    await repository.clearMessages();

    const snapshot = await repository.load();
    expect(snapshot.messages).toEqual([]);
    expect(snapshot.sources).toHaveLength(1);
  });

  it("merges stored preferences over the defaults", async () => {
    await repository.savePreferences({
      onboarded: true,
      demoLoaded: true,
      reduceMotion: false,
      currency: "USD",
      theme: "system",
    });

    const prefs = await repository.getPreferences();
    expect(prefs.onboarded).toBe(true);
    expect(prefs.demoLoaded).toBe(true);
  });

  it("returns defaults when nothing has been saved", async () => {
    const prefs = await repository.getPreferences();
    expect(prefs.onboarded).toBe(false);
    expect(prefs.demoLoaded).toBe(false);
  });

  it("clearAll removes every kind of record", async () => {
    await repository.saveSource(source("s1"));
    await repository.saveCommitments([commitment("c1", "s1")]);
    await repository.saveMessages([message("m1", NOW)]);
    await repository.savePreferences({
      onboarded: true,
      demoLoaded: true,
      reduceMotion: false,
      currency: "USD",
      theme: "system",
    });

    await repository.clearAll();

    const snapshot = await repository.load();
    expect(snapshot.sources).toEqual([]);
    expect(snapshot.commitments).toEqual([]);
    expect(snapshot.messages).toEqual([]);
    expect((await repository.getPreferences()).onboarded).toBe(false);
  });
});
