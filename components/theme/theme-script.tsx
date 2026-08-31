/**
 * Anti-flash theme script.
 *
 * Runs before React hydrates. Must stay a plain string — it cannot import
 * lib/theme/apply.ts, since that would pull a module graph into an inline
 * script tag. Keep this in sync with resolveTheme()/applyTheme() by hand.
 */
const SCRIPT = `
(function () {
  try {
    var stored = window.localStorage.getItem("morrow-theme") || "system";
    var resolved = stored === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : stored;
    document.documentElement.dataset.theme = resolved;
  } catch (e) {
    document.documentElement.dataset.theme = "dark";
  }
})();
`;

/** Renders as a real, synchronous <script> tag — needed to run before hydration. */
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
