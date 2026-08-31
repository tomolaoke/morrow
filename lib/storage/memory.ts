/**
 * In-memory WorkspaceRepository.
 *
 * Used by tests, and as the fallback when IndexedDB is unavailable (private
 * browsing modes, disabled storage). The app stays fully usable in that case;
 * it simply cannot persist across a reload, and the UI says so.
 */

import type {
  ChatMessage,
  Commitment,
  Source,
  Workflow,
} from "@/lib/domain/types";
import {
  DEFAULT_PREFERENCES,
  type Preferences,
  type WorkspaceRepository,
  type WorkspaceSnapshot,
} from "./repository";

export class MemoryRepository implements WorkspaceRepository {
  private sources = new Map<string, Source>();
  private commitments = new Map<string, Commitment>();
  private workflows = new Map<string, Workflow>();
  private messages = new Map<string, ChatMessage>();
  private preferences: Preferences = { ...DEFAULT_PREFERENCES };

  async load(): Promise<WorkspaceSnapshot> {
    return {
      sources: [...this.sources.values()],
      commitments: [...this.commitments.values()],
      workflows: [...this.workflows.values()],
      messages: [...this.messages.values()].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt),
      ),
    };
  }

  async saveSource(source: Source): Promise<void> {
    this.sources.set(source.id, source);
  }

  async deleteSource(id: string): Promise<void> {
    this.sources.delete(id);
  }

  async saveCommitment(commitment: Commitment): Promise<void> {
    this.commitments.set(commitment.id, commitment);
  }

  async saveCommitments(commitments: Commitment[]): Promise<void> {
    for (const c of commitments) this.commitments.set(c.id, c);
  }

  async deleteCommitmentsForSource(sourceId: string): Promise<void> {
    for (const [id, c] of this.commitments) {
      if (c.sourceId === sourceId) this.commitments.delete(id);
    }
  }

  async saveWorkflow(workflow: Workflow): Promise<void> {
    this.workflows.set(workflow.id, workflow);
  }

  async deleteWorkflow(id: string): Promise<void> {
    this.workflows.delete(id);
  }

  async saveMessages(messages: ChatMessage[]): Promise<void> {
    for (const m of messages) this.messages.set(m.id, m);
  }

  async clearMessages(): Promise<void> {
    this.messages.clear();
  }

  async getPreferences(): Promise<Preferences> {
    return { ...this.preferences };
  }

  async savePreferences(preferences: Preferences): Promise<void> {
    this.preferences = { ...preferences };
  }

  async clearAll(): Promise<void> {
    this.sources.clear();
    this.commitments.clear();
    this.workflows.clear();
    this.messages.clear();
    this.preferences = { ...DEFAULT_PREFERENCES };
  }
}
