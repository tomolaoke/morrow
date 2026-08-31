import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IntelligenceItem } from "@/components/inbox/intelligence-item";
import type { Workspace } from "@/lib/domain/queries";
import type { Commitment, Source } from "@/lib/domain/types";
import { expectNoA11yViolations } from "../helpers/axe";

/**
 * IntelligenceItem is a pure, prop-driven component — it takes the workspace
 * as a prop rather than reading it via useWorkspace(), so these tests render
 * it directly with no provider, exactly as it is actually used in Inbox.
 */

const NOW = "2026-08-29T14:00:00.000Z";

function source(overrides: Partial<Source> = {}): Source {
  return {
    id: "s1",
    title: "Internet subscription renewal",
    kind: "text",
    content: "renews automatically",
    charCount: 21,
    createdAt: NOW,
    analysis: {
      status: "analyzed",
      summary: "Renews automatically for NGN 22,500 unless cancelled.",
      attentionItems: [],
      analyzedAt: NOW,
    },
    ...overrides,
  };
}

function commitment(overrides: Partial<Commitment> = {}): Commitment {
  return {
    id: "c1",
    sourceId: "s1",
    title: "Decide whether to renew the internet plan",
    type: "renewal",
    priority: "medium",
    dueAt: "2026-09-02T12:00:00.000Z",
    confidence: 0.85,
    evidence: [],
    status: "open",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("IntelligenceItem", () => {
  it("shows the source, why it matters, and what was detected", () => {
    const src = source();
    const workspace: Workspace = { sources: [src], commitments: [commitment()] };

    render(<IntelligenceItem source={src} workspace={workspace} />);

    expect(
      screen.getByRole("link", { name: "Internet subscription renewal" }),
    ).toHaveAttribute("href", "/sources/s1");
    expect(screen.getByText(/Renews automatically/)).toBeInTheDocument();
    expect(screen.getByText("Morrow detected")).toBeInTheDocument();
    expect(
      screen.getByText("Decide whether to renew the internet plan"),
    ).toBeInTheDocument();
  });

  it("says plainly when nothing actionable was found", () => {
    const src = source();
    render(<IntelligenceItem source={src} workspace={{ sources: [src], commitments: [] }} />);

    expect(
      screen.getByText(/found nothing you need to act on/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Morrow detected")).not.toBeInTheDocument();
  });

  it("flags attention items without inventing detail", () => {
    const src = source({
      analysis: {
        status: "analyzed",
        summary: "x",
        attentionItems: [
          { title: "Auto-renews", detail: "d", severity: "medium", evidence: [] },
        ],
        analyzedAt: NOW,
      },
    });

    render(<IntelligenceItem source={src} workspace={{ sources: [src], commitments: [] }} />);
    expect(screen.getByText("1 thing worth noticing")).toBeInTheDocument();
  });

  it("caps visible commitments and reports the overflow honestly", () => {
    const src = source();
    const commitments = Array.from({ length: 5 }, (_, i) =>
      commitment({ id: `c${i}`, title: `Task ${i}` }),
    );

    render(<IntelligenceItem source={src} workspace={{ sources: [src], commitments }} />);

    expect(screen.getAllByText(/^Task /)).toHaveLength(3);
    expect(screen.getByText("+2 more actions")).toBeInTheDocument();
  });

  it("only links to Actions when something was actually detected", () => {
    const src = source();
    const { rerender } = render(
      <IntelligenceItem source={src} workspace={{ sources: [src], commitments: [] }} />,
    );
    expect(screen.queryByRole("link", { name: "View in Actions" })).toBeNull();

    rerender(
      <IntelligenceItem
        source={src}
        workspace={{ sources: [src], commitments: [commitment()] }}
      />,
    );
    expect(screen.getByRole("link", { name: "View in Actions" })).toHaveAttribute(
      "href",
      "/actions",
    );
  });

  it("has no serious accessibility violations", async () => {
    const src = source();
    const { container } = render(
      <IntelligenceItem source={src} workspace={{ sources: [src], commitments: [commitment()] }} />,
    );
    await expectNoA11yViolations(container);
  });
});
