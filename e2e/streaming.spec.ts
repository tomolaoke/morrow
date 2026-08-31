import { expect, test } from "@playwright/test";

/**
 * Streaming behaviour, including the start -> stop -> preserve -> resend flow
 * the FE-06 brief calls out.
 *
 * Tokens arrive from the stub provider with a real delay, so "stop mid-stream"
 * is genuinely mid-stream rather than a race with an already-finished request.
 */

async function seedWorkspace(page: import("@playwright/test").Page) {
  await page.goto("/today");
  await page.getByRole("button", { name: "Load demo workspace" }).click();
  // Today's h1 is stable; the dynamic read on the day lives in the insight
  // panel below it.
  await expect(
    page.getByRole("heading", { name: "Today", level: 1 }),
  ).toBeVisible();
  await expect(
    page.locator(`[aria-label="Morrow's read on your day"]`),
  ).toContainText(/overdue|attention today|needs you right now/);
}

test.describe("Ask Morrow streaming", () => {
  test.beforeEach(async ({ page }) => {
    await seedWorkspace(page);
    await page.goto("/ask");
  });

  test("streams a response token by token and grounds it in the workspace", async ({
    page,
  }) => {
    await page.getByLabel("Ask Morrow a question").fill("What is due today?");
    await page.getByRole("button", { name: "Send" }).click();

    // Thinking state comes first, before any token.
    await expect(page.getByText(/Morrow is (thinking|reading)/)).toBeVisible();

    const answer = page.getByRole("article").last();

    // Partial text is visible well before the response completes.
    await expect(answer).toContainText("You have", { timeout: 15_000 });

    // And the full answer eventually lands.
    await expect(answer).toContainText("later this week", { timeout: 20_000 });

    // The answer cites which workspace records informed it.
    await expect(page.getByText("Answered using")).toBeVisible();
  });

  test("stop halts generation, preserves the partial answer, and re-enables input", async ({
    page,
  }) => {
    await page.getByLabel("Ask Morrow a question").fill("What is due today?");
    await page.getByRole("button", { name: "Send" }).click();

    const answer = page.getByRole("article").last();
    await expect(answer).toContainText("You have", { timeout: 15_000 });

    const stop = page.getByRole("button", { name: "Stop" });
    await expect(stop).toBeVisible();
    await stop.click();

    // The partial response is kept and labelled as stopped, not discarded.
    await expect(
      page.getByText(/You stopped this response/),
    ).toBeVisible();
    const partial = (await answer.textContent()) ?? "";
    expect(partial).toContain("You have");
    expect(partial).not.toContain("later this week");

    // The composer is usable again immediately.
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
    await expect(page.getByLabel("Ask Morrow a question")).toBeEnabled();

    // The stopped text stays put while a second turn runs.
    await page.getByLabel("Ask Morrow a question").fill("And what about payments?");
    await page.getByRole("button", { name: "Send" }).click();

    await expect(page.getByRole("article")).toHaveCount(2, { timeout: 20_000 });
    await expect(page.getByRole("article").first()).toContainText("You have");
  });

  test("suggested prompts run against real workspace data", async ({ page }) => {
    await page
      .getByRole("button", { name: "What needs my attention today?" })
      .click();

    await expect(page.getByRole("article").last()).toContainText("You have", {
      timeout: 20_000,
    });
  });

  test("the conversation survives navigating away and back", async ({ page }) => {
    await page.getByLabel("Ask Morrow a question").fill("What is due today?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("article").last()).toContainText(
      "later this week",
      { timeout: 20_000 },
    );

    // Send returning means the turn has been persisted, not merely rendered.
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible();

    await page.goto("/today");
    await page.goto("/ask");

    await expect(page.getByText("What is due today?")).toBeVisible();
    await expect(page.getByRole("article").last()).toContainText("You have");
  });

  test("Morrow does not claim it changed anything", async ({ page }) => {
    await page.getByLabel("Ask Morrow a question").fill("What is due today?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("article").last()).toContainText(
      "later this week",
      { timeout: 20_000 },
    );

    // The UI states the limitation explicitly, next to the composer.
    await expect(
      page.getByText(/cannot complete, snooze or create actions/i),
    ).toBeVisible();
  });
});
