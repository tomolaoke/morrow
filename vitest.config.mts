import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const root = import.meta.dirname;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": root,
      // `server-only` throws by design when imported outside a server
      // component. Unit tests exercise these modules directly, so it is
      // stubbed rather than skipped — the guard still applies in the real build.
      "server-only": path.resolve(root, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "jsdom",
    // jsdom disables localStorage/sessionStorage for an opaque origin like
    // the default about:blank. A real http(s) URL is needed for the theme
    // preference tests, which exercise localStorage directly.
    environmentOptions: {
      jsdom: { url: "http://localhost:3000/" },
    },
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    // Playwright specs live in e2e/ and are run by Playwright, not Vitest.
    exclude: ["e2e/**", "node_modules/**"],
  },
});
