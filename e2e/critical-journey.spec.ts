import { expect, test } from "@playwright/test";

/**
 * The journey the whole product exists to deliver:
 *
 *   add information -> analyze -> commitment appears -> complete it
 *
 * Runs against the production build and a stub AI provider.
 */

const BILL = `IKEJA ELECTRIC - STATEMENT OF ACCOUNT

Account: 4471-2280-11
Current charges: NGN 38,400.00

Payment is due no later than 3 September 2026. A late fee applies afterwards.`;

test.describe("critical journey", () => {
  test("add information, analyze it, then complete the extracted action", async ({
    page,
  }) => {
    await page.goto("/inbox");

    await page
      .getByLabel("Title", { exact: false })
      .fill("Electricity statement");
    await page.getByLabel("Content").fill(BILL);

    await page.getByRole("button", { name: "Analyze" }).click();

    // The analysis outcome names the source and reports what was found.
    await expect(page.getByText(/Morrow found 1 action/i)).toBeVisible({
      timeout: 30_000,
    });

    // The extracted commitment reaches the workspace.
    await page.goto("/actions");
    const card = page.getByRole("article").filter({
      hasText: "Pay the electricity bill",
    });
    await expect(card).toBeVisible();

    // Evidence is real and inspectable. Scoped to the blockquote, since the
    // amount also appears as the card's headline figure.
    await card.getByRole("button", { name: /^Why Morrow flagged/ }).click();
    await expect(card.locator("blockquote").first()).toContainText(/NGN\s?38,400/);

    // Completing it moves it out of the active list and into Completed.
    await card.getByRole("button", { name: /^Complete / }).click();
    await expect(
      page.getByRole("radio", { name: /Completed/ }),
    ).toContainText("1");

    // And the change survives a reload, because it was actually persisted.
    await page.reload();
    await page.getByRole("radio", { name: /Completed/ }).click();
    await expect(
      page.getByRole("article").filter({ hasText: "Pay the electricity bill" }),
    ).toBeVisible();
  });

  test("a source keeps its provenance and original text", async ({ page }) => {
    await page.goto("/inbox");
    await page.getByLabel("Content").fill(BILL);
    await page.getByRole("button", { name: "Analyze" }).click();

    await page.getByRole("link", { name: "View source" }).click();

    await expect(
      page.getByRole("heading", { name: /What Morrow understood/i }),
    ).toBeVisible();
    await expect(page.getByText(/Extracted by stub-model/)).toBeVisible();

    // The user can always get back to exactly what they submitted.
    await page.getByText("Show the original text").click();
    await expect(page.getByText("Account: 4471-2280-11")).toBeVisible();
  });

  test("the demo workspace makes the product explorable immediately", async ({
    page,
  }) => {
    await page.goto("/today");
    await page.getByRole("button", { name: "Load demo workspace" }).click();

    await expect(
      page.getByRole("heading", { name: "Today", level: 1 }),
    ).toBeVisible();
    await expect(
      page.locator(`[aria-label="Morrow's read on your day"]`),
    ).toContainText(/overdue|attention today|needs you right now/);
    await expect(page.getByText("Pay electricity bill")).toBeVisible();
  });

  test("an analysis failure keeps the source and offers a retry", async ({
    page,
  }) => {
    await page.goto("/inbox");
    // The stub returns 503 when it sees this marker.
    await page.getByLabel("Content").fill("FORCE_PROVIDER_ERROR please fail");
    await page.getByRole("button", { name: "Analyze" }).click();

    // Scoped to main: Next.js renders its own role="alert" route announcer.
    const alert = page.locator('main [role="alert"]');
    await expect(alert).toBeVisible({ timeout: 30_000 });
    // The error states what happened, that the data survived, and what next.
    await expect(alert).toContainText(/could not analyze/i);
    await expect(alert).toContainText(/was saved/i);
    await expect(
      alert.getByRole("button", { name: /Retry analysis/i }),
    ).toBeVisible();

    // The source itself still exists despite the AI failing.
    await page.goto("/sources");
    await expect(page.getByText("Analysis failed")).toBeVisible();
  });
});

test.describe("empty and navigation states", () => {
  test("an empty workspace explains what to do rather than showing nothing", async ({
    page,
  }) => {
    await page.goto("/today");
    await expect(
      page.getByRole("heading", { name: "Nothing in Morrow yet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Add something to the Inbox/ }),
    ).toBeVisible();
  });

  test("every primary surface is reachable and has one h1", async ({ page }) => {
    for (const [path, heading] of [
      // "Today" is the h1 once the workspace has anything in it; the empty
      // workspace this test actually exercises still gets its own heading.
      ["/today", /Nothing in Morrow yet|^Today$/],
      ["/inbox", /Give Morrow something/],
      ["/actions", /Everything Morrow found/],
      ["/ask", /Ask about your workspace/],
      ["/sources", /Everything Morrow knows started here/],
      // /community is gated behind sign-in (see proxy.ts) whenever Supabase
      // is configured for the running build — this E2E suite runs against
      // whatever .env.local actually has, so an unauthenticated visit here
      // correctly lands on the sign-in page, not Community itself.
      ["/community", /Workflows worth reusing|Sign in to Morrow/],
      ["/settings", /Your workspace/],
    ] as const) {
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveText(heading);
    }
  });
});
