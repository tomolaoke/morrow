import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CommitmentCard } from "@/components/actions/commitment-card";
import { useWorkspace } from "@/components/workspace/workspace-provider";
import type { Commitment } from "@/lib/domain/types";
import { expectNoA11yViolations } from "../helpers/axe";
import { makeCommitment, makeSource, renderWithWorkspace } from "../helpers/render";

/**
 * Reads the commitment back out of the workspace on every render.
 *
 * The card itself is a pure prop-driven component, exactly as the pages use
 * it. This harness stands in for the page, so a status change made through
 * the provider is reflected in what the card renders.
 */
function CardHarness({ id }: { id: string }) {
  const { workspace } = useWorkspace();
  const commitment = workspace.commitments.find((c) => c.id === id);
  return commitment ? <CommitmentCard commitment={commitment} /> : null;
}

/**
 * Renders one card with the surrounding workspace seeded, then waits for the
 * provider to finish its initial load.
 */
async function renderCard(overrides: Partial<Commitment> = {}) {
  const commitment = makeCommitment(overrides);
  const utils = await renderWithWorkspace(<CardHarness id={commitment.id} />, {
    sources: [makeSource()],
    commitments: [commitment],
  });
  await screen.findByRole("heading", { name: commitment.title });
  return utils;
}

describe("CommitmentCard", () => {
  it("shows the title, amount and due date", async () => {
    await renderCard();

    expect(
      screen.getByRole("heading", { name: "Pay electricity bill" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/38,400/)).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
  });

  it("states the type and priority in text, not by colour alone", async () => {
    await renderCard();

    expect(screen.getByText("Payment")).toBeInTheDocument();
    expect(screen.getByText("High priority")).toBeInTheDocument();
  });

  it("keeps evidence collapsed until asked, then shows the verbatim quote", async () => {
    const user = userEvent.setup();
    await renderCard();

    const toggle = screen.getByRole("button", { name: /why morrow flagged/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/Total due: NGN 38,400\.00/),
    ).toBeInTheDocument();
  });

  it("says evidence is unavailable rather than showing a fabricated quote", async () => {
    const user = userEvent.setup();
    await renderCard({ evidence: [] });

    await user.click(screen.getByRole("button", { name: /why morrow flagged/i }));

    expect(screen.getByText(/Evidence unavailable/i)).toBeInTheDocument();
  });

  it("surfaces the model's confidence honestly", async () => {
    await renderCard({ confidence: 0.3 });
    expect(screen.getByText("Low confidence")).toBeInTheDocument();
  });

  it("completing updates the card and persists the change", async () => {
    const user = userEvent.setup();
    const { repository } = await renderCard();

    await user.click(screen.getByRole("button", { name: /^complete/i }));

    await waitFor(() => expect(screen.getByText("Completed")).toBeInTheDocument());

    const snapshot = await repository.load();
    expect(snapshot.commitments[0].status).toBe("completed");
    expect(snapshot.commitments[0].completedAt).toBeTruthy();
  });

  it("offers Reopen once completed, and reopening restores the open state", async () => {
    const user = userEvent.setup();
    const { repository } = await renderCard({ status: "completed" });

    await user.click(screen.getByRole("button", { name: /^reopen/i }));

    await waitFor(async () => {
      const snapshot = await repository.load();
      expect(snapshot.commitments[0].status).toBe("open");
    });
  });

  it("snoozing moves the item out of the active view", async () => {
    const user = userEvent.setup();
    const { repository } = await renderCard();

    await user.click(screen.getByRole("button", { name: /^snooze .* for 1 day$/i }));

    await waitFor(async () => {
      const snapshot = await repository.load();
      expect(snapshot.commitments[0].status).toBe("snoozed");
      expect(snapshot.commitments[0].snoozedUntil).toBeTruthy();
    });
  });

  it("dismissing persists a dismissed status without a completion time", async () => {
    const user = userEvent.setup();
    const { repository } = await renderCard();

    await user.click(screen.getByRole("button", { name: /^dismiss/i }));

    await waitFor(async () => {
      const snapshot = await repository.load();
      expect(snapshot.commitments[0].status).toBe("dismissed");
      expect(snapshot.commitments[0].completedAt).toBeUndefined();
    });
  });

  it("links back to the source it came from", async () => {
    await renderCard();

    const link = screen.getByRole("link", { name: /view the source of/i });
    expect(link).toHaveAttribute("href", "/sources/s1");
  });

  it("every action control names the item it acts on", async () => {
    await renderCard();

    // Screen reader users hear "Complete Pay electricity bill", not a bare
    // "Complete" repeated identically down a list of cards.
    for (const label of [
      "Complete Pay electricity bill",
      "Snooze Pay electricity bill for 1 day",
      "Dismiss Pay electricity bill",
      "Why Morrow flagged Pay electricity bill",
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
  });

  it("has no serious accessibility violations", async () => {
    const user = userEvent.setup();
    const { container } = await renderCard();

    await expectNoA11yViolations(container);

    // And again with the evidence disclosure expanded.
    await user.click(screen.getByRole("button", { name: /why morrow flagged/i }));
    await expectNoA11yViolations(container);
  });
});
