import { defineConfig, devices } from "@playwright/test";

const APP_PORT = 3100;
const STUB_PORT = 4010;

/**
 * E2E configuration.
 *
 * The app runs against a local stub provider rather than Groq, so the suite
 * is deterministic, offline and free. Everything else — route handlers,
 * validation, streaming, storage — is the real implementation.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",

  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    trace: "on-first-retry",
    // The product is dark-first; testing it any other way would be wrong.
    colorScheme: "dark",
  },

  /*
   * `channel: "chrome"` uses the Chrome already installed on the machine
   * instead of Playwright's bundled Chromium. Set PLAYWRIGHT_USE_BUNDLED=1 to
   * use the downloaded browser instead, which is the better default in CI
   * where the version should be pinned.
   */
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.PLAYWRIGHT_USE_BUNDLED ? {} : { channel: "chrome" }),
      },
    },
    // 390px covers the narrow end of the responsive range the spec requires.
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        ...(process.env.PLAYWRIGHT_USE_BUNDLED ? {} : { channel: "chrome" }),
      },
    },
  ],

  webServer: [
    {
      command: "node e2e/stub-provider.mjs",
      port: STUB_PORT,
      reuseExistingServer: !process.env.CI,
      stdout: "ignore",
    },
    {
      // Production build: this is what actually ships, and it catches
      // build-only failures a dev server would hide.
      command: "npm run build && npm run start -- --port 3100",
      port: APP_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        // A placeholder key: the stub does not check it, but the route
        // requires one to be configured, exactly as production does.
        GROQ_API_KEY: "test-key-not-a-real-secret",
        GROQ_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`,
        GROQ_MODEL: "stub-model",
      },
    },
  ],
});
