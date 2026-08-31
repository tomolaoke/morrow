# Testing (Capstone Evidence)

All results below are from commands actually run against this repository on 2026-08-31,
against the current `HEAD`. Nothing here is estimated.

## Unit / component tests

```
npm test -- --run
```

**223/223 tests passing**, 15 test files, using Vitest + React Testing Library. Includes
component-level `axe-core` accessibility assertions (a narrower, faster-running check than
the full-page audit below — it scans one rendered component in isolation, not a real page),
and `tests/ocr/client.test.ts` (8 tests) covering the OCR client's success path, provider
error responses, retryable vs. non-retryable failure classification (5xx/429 vs. 4xx),
and network-level failure — all against a mocked `fetch`, no real network calls in the
suite.

## End-to-end tests

```
npx playwright test
```

**40/40 tests passing** across `desktop` and `mobile` Playwright projects, run against a
real production build (`next build && next start`), not the dev server. Covers:

- `e2e/critical-journey.spec.ts` — the full add → analyze → commitment → complete loop,
  provenance/evidence display, the demo workspace, empty states, and a forced
  provider-failure path that confirms the source survives and offers retry.
- `e2e/streaming.spec.ts` — Ask Morrow's real SSE streaming, stop mid-generation, grounded
  suggested prompts, conversation persistence across navigation, and a check that Morrow's
  answers never claim to have changed anything.
- `e2e/accessibility-audit.spec.ts` — see below.

One test in `streaming.spec.ts` has occasionally been timing-sensitive (asserts a transient
"thinking" indicator within a 5s window) under full-suite parallel CPU contention in
earlier runs; the most recent full run passed 40/40 including this test with no retry
needed.

## Full-page accessibility audit

```
npx playwright test e2e/accessibility-audit.spec.ts
```

New this session. Uses `@axe-core/playwright` to inject a real WCAG 2.1 A/AA scan into 9
fully-rendered routes, in an actual Chromium instance against the production build — a
genuinely stronger claim than the component-level axe checks above, which never render a
full page with real navigation chrome.

**Routes audited:** `/`, `/today`, `/inbox`, `/actions`, `/ask`, `/sources`, `/settings`,
`/sign-in`, `/sign-up`.

`/community` is deliberately excluded: it now requires sign-in whenever Supabase is
configured, and auditing a redirect target you can't actually reach in an unauthenticated
run would not be a real result. The sign-in page it redirects to is already covered.

**Result: 18/18 passing** (9 routes × 2 device profiles), zero violations against the
current build. Real violations were found and fixed across two verification passes — a
`link-in-text-block` failure on `/ask`, and three dark-mode-only contrast bugs on the
sign-in/sign-up and landing pages that a previous pass had never actually caught, because
the audit browser's default light color-scheme preference meant "18/18 passing" had never
exercised real dark-mode CSS until the landing/auth pages were pinned to an explicit dark
theme. See [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md) for the full list and fixes.

## Lighthouse

Run with `lighthouse` (devDependency, invoked directly — `npx` had repeated network
failures on this machine) against a real production server on port 3050, using the
system-installed Chrome (`CHROME_PATH`) rather than Lighthouse's bundled Chromium
download, which was also unreliable on this network.

```
CHROME_PATH="<path to chrome.exe>" node_modules/.bin/lighthouse <url> \
  --output=json --output-path=<path> [--preset=desktop] --chrome-flags="--headless"
```

| Page | Desktop P/A11y/BP/SEO | Mobile P/A11y/BP/SEO |
|---|---|---|
| Landing (`/`) | 99 / 100 / 100 / 100 | 72 / 100 / 100 / 100 |
| Sign-in | 99 / 100 / 100 / 100 | 82 / 100 / 100 / 100 |
| Today (`/today`) | 98 / 100 / 100 / 100 | 68 / 100 / 100 / 100 |

Mobile performance in the 60s-80s reflects Lighthouse's 4x CPU throttle against a
hydrated React app; this was checked against the actual `unused-javascript` and
render-blocking audits and is consistent with normal Next.js/React hydration cost, not a
Morrow-specific defect that was left unaddressed.

Accessibility bugs caught by these runs and fixed: heading-order on Today, a missing
`<main>` landmark on the auth pages, and — in a later pass, after the landing page was
redesigned — a missing `<main>` landmark on the landing page itself. All re-verified at
100/100 accessibility after each fix.

**A real methodology mistake worth recording**: mid-session, a Lighthouse re-run of the
landing page kept reporting the pre-fix `landmark-one-main` score even after the `<main>`
element had genuinely been added to the source. The cause was an actual bug in the
verification process, not the app: an earlier `next start` process was still bound to the
test port and silently serving a stale build, while a second `next start` attempt failed
with `EADDRINUSE` and was never actually noticed until `curl`'ing the served HTML directly
showed no `<main>` tag. Fixed by killing the stale process by PID and confirming the
served HTML before re-running Lighthouse. Recorded here because "the audit says X" is only
as trustworthy as knowing what was actually being audited.

A cosmetic `EPERM` error appears in every run's console output during Windows temp-dir
cleanup; it does not affect report generation and was confirmed by inspecting the output
files after each run.

## What is not covered

- No load/performance testing beyond Lighthouse's single-page audits.
- No cross-browser testing beyond Chromium (Playwright's `desktop`/`mobile` projects both
  use Chromium-based configurations).
- No penetration testing of the Supabase RLS policies beyond the manual adversarial
  two-account test described in [ReviewerNotes.md](ReviewerNotes.md).
- The OCR success path was verified live against the real OCR.space API (using their
  published public test key) as a manual integration check — a real network round trip,
  a real provider error response, and a real successful extraction were all observed —
  but this is not part of the automated suite, since it depends on an external service
  and a key the repository does not ship with. The client logic itself (success, provider
  errors, retryable classification, network failure) is unit-tested with a mocked `fetch`
  in `tests/ocr/client.test.ts`.
