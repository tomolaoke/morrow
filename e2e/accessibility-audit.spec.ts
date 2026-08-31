import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Full-page accessibility audit.
 *
 * This is a genuinely different claim from the component-level axe
 * assertions in tests/helpers/axe.ts: those scan one rendered component in
 * isolation inside jsdom. This scans real, fully-rendered pages — real
 * navigation chrome, real fonts, real layout — in an actual Chromium
 * instance, against the production build. WCAG 2.1 AA is the target tag set.
 *
 * Public and unauthenticated-reachable routes only. /community is excluded
 * deliberately: it requires sign-in whenever Supabase is configured (see
 * proxy.ts), and auditing a page you can't actually reach in this run would
 * not be a real result — auditing the sign-in redirect it produces instead
 * is covered by the /sign-in case already in this list.
 */

const ROUTES = [
  "/",
  "/today",
  "/inbox",
  "/actions",
  "/ask",
  "/sources",
  "/settings",
  "/sign-in",
  "/sign-up",
] as const;

for (const route of ROUTES) {
  test(`accessibility: ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    if (results.violations.length > 0) {
      const report = results.violations
        .map(
          (v) =>
            `${v.id} (${v.impact}): ${v.help}\n` +
            v.nodes.map((n) => `  ${n.target.join(" ")}: ${n.failureSummary}`).join("\n"),
        )
        .join("\n\n");
      console.log(`\n--- ${route} violations ---\n${report}\n`);
    }

    expect(results.violations, `${route} should have no WCAG 2.1 AA violations`).toEqual(
      [],
    );
  });
}
