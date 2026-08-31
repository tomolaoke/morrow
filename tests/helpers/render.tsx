import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { WorkspaceProvider } from "@/components/workspace/workspace-provider";
import { MemoryRepository } from "@/lib/storage/memory";
import { resetRepositorySelection, setRepositoryForTesting } from "@/lib/storage";
import type { Commitment, Source } from "@/lib/domain/types";

/**
 * Renders a component inside a real WorkspaceProvider backed by an in-memory
 * repository, seeded with the given records.
 *
 * The provider is the real one, so these tests exercise the actual state
 * transitions and persistence calls rather than a mock.
 */
export async function renderWithWorkspace(
  ui: ReactElement,
  seed: { sources?: Source[]; commitments?: Commitment[] } = {},
): Promise<RenderResult & { repository: MemoryRepository }> {
  resetRepositorySelection();

  const repository = new MemoryRepository();
  for (const source of seed.sources ?? []) await repository.saveSource(source);
  await repository.saveCommitments(seed.commitments ?? []);

  setRepositoryForTesting(repository);

  const result = render(<WorkspaceProvider>{ui}</WorkspaceProvider>);
  return { ...result, repository };
}

const NOW = new Date("2026-08-29T14:00:00");

/**
 * Later today, in local time.
 *
 * Component tests render against the real clock, so a fixture due date must be
 * relative to it. A hardcoded date silently becomes "Yesterday" the next day.
 */
function laterToday(): string {
  const d = new Date();
  d.setHours(23, 0, 0, 0);
  return d.toISOString();
}

export function makeSource(overrides: Partial<Source> = {}): Source {
  const content = overrides.content ?? "Total due: NGN 38,400.00";
  return {
    id: "s1",
    title: "Electricity statement",
    kind: "text",
    content,
    charCount: content.length,
    createdAt: NOW.toISOString(),
    analysis: { status: "analyzed", summary: "A bill." },
    ...overrides,
  };
}

export function makeCommitment(overrides: Partial<Commitment> = {}): Commitment {
  return {
    id: "c1",
    sourceId: "s1",
    title: "Pay electricity bill",
    type: "payment",
    priority: "high",
    dueAt: laterToday(),
    amount: { value: 38400, currency: "NGN" },
    confidence: 0.95,
    evidence: [{ text: "Total due: NGN 38,400.00" }],
    status: "open",
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}
