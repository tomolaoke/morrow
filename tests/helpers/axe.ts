import axe from "axe-core";
import { expect } from "vitest";

/**
 * Runs axe against a rendered container and fails the test on any violation
 * at "serious" or "critical" impact.
 *
 * axe-core is used directly rather than through a matcher package: it is one
 * fewer dependency, and the failure message here is more useful than the
 * generic one.
 */
export async function expectNoA11yViolations(
  container: HTMLElement,
): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // A component rendered in isolation has no landmarks or page-level
      // structure by definition; those are asserted at the page level instead.
      region: { enabled: false },
      "page-has-heading-one": { enabled: false },
      "landmark-one-main": { enabled: false },
    },
  });

  const serious = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical",
  );

  if (serious.length > 0) {
    const report = serious
      .map(
        (violation) =>
          `${violation.id} (${violation.impact}): ${violation.help}\n` +
          violation.nodes.map((node) => `  ${node.html}`).join("\n"),
      )
      .join("\n\n");

    expect.fail(`Accessibility violations found:\n\n${report}`);
  }
}
