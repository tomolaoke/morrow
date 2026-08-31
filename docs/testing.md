# Testing

## Commands

```bash
npm test                  # Vitest — unit, integration, component, accessibility
npm run test:watch        # Vitest in watch mode
npm run test:e2e          # Playwright — critical journey and streaming
npm run test:e2e:install  # one-time browser download
npm run verify            # typecheck + lint + test + build
```

## Stack

| Tool | Used for | Why |
|---|---|---|
| Vitest | Unit, integration, component | Same transform pipeline as the app; fast |
| React Testing Library | Component behaviour | Tests what a user can do, not internals |
| axe-core | Accessibility assertions | Used directly — one fewer dependency, better failure output |
| fake-indexeddb | Storage | Real IndexedDB semantics: transactions, indexes, keys |
| Playwright | E2E | Real browser, real production build |

## What is covered

**165 Vitest tests across 9 files.**

| File | Covers |
|---|---|
| `tests/domain/dates.test.ts` | Temporal buckets, DST-safe day arithmetic, snooze resurfacing, formatting |
| `tests/domain/commitments.test.ts` | Status transitions, invariants, urgency ordering, grouping, currency fallback |
| `tests/domain/sources.test.ts` | Title derivation, source creation, analysis → commitment conversion |
| `tests/validation/analysis.test.ts` | Zod schema, shape coercion, evidence grounding, business validation |
| `tests/ai/analyze.test.ts` | Full pipeline: success, repair, double failure, every error mapping |
| `tests/ai/context.test.ts` | Intent routing, tool execution, payload shape and limits |
| `tests/storage/repository.test.ts` | Both repository implementations against one shared contract |
| `tests/components/commitment-card.test.tsx` | Rendering, all four transitions, evidence disclosure, axe |
| `tests/components/chat-streaming.test.tsx` | Streaming lifecycle, stop, preservation, retry, context payload |

**E2E:** 11 specs in `e2e/critical-journey.spec.ts` and `e2e/streaming.spec.ts`, run at
both desktop and 390px — 22 test runs, all passing.

Playwright uses the **system Chrome** by default (`channel: "chrome"`), because the
bundled Chromium download is unreliable on some networks. Set `PLAYWRIGHT_USE_BUNDLED=1`
to use the pinned download instead, which is the better choice in CI.

## Principles

### Test the rule, not the implementation

The domain layer has no dependencies, so its tests need no renderer, network or database.
`getTemporalBucket` is tested against a fixed clock across every boundary — 10 days
overdue, yesterday, today, tomorrow, day 7, day 8, no date, unparseable date.

### Fixed clocks everywhere

Every temporal test uses `NOW = new Date("2026-08-29T14:00:00")` and offsets from it. No
test result changes because it ran at 23:59.

### Both storage implementations, one contract

`describe.each` runs `MemoryRepository` and `IndexedDbRepository` through the same suite.
If they ever diverge, the suite fails — which is what makes the repository abstraction
trustworthy rather than merely present.

### Stub the provider, not the product

In E2E, only Groq is replaced (`e2e/stub-provider.mjs`). The route handlers, validation,
evidence grounding, SSE parsing and IndexedDB writes under test are the real
implementations, running against a real production build.

The stub builds its evidence quotes from the submitted text, so grounding is exercised
honestly rather than bypassed. It emits tokens with a real delay, so "stop mid-stream" is
genuinely mid-stream. Including `FORCE_PROVIDER_ERROR` in the text makes it return 503, so
failure handling is testable.

### Test the failure paths

`tests/ai/analyze.test.ts` asserts every provider status maps to the right internal code,
that a repair attempt receives the validation error, and that the API key never appears in
a request body. E2E asserts that a provider failure leaves the source saved and offers a
retry.

### Accessibility in the suite, not as an afterthought

`expectNoA11yViolations` fails on any serious or critical axe violation, run both
collapsed and expanded. This caught a real defect: `"CompletePay electricity bill"` as a
computed accessible name.

## What testing did not catch

Worth recording, because it is the most useful thing in this document.

The persistence bug — completing an action never wrote to IndexedDB — survived the entire
suite. The component tests asserted `repository.load()` showed `status: "completed"` and
**passed**, because React Testing Library's `act()` flushes updates early enough to mask
the race that breaks it under real browser scheduling.

It was found by clicking the button in a browser and reloading.

The lesson is not "write more tests". It is that tests verify the units, and the product
is not the units. Manual verification of the real thing is not optional.

## Known gaps

- No visual regression testing
- No manual screen-reader pass (NVDA / VoiceOver); axe catches roughly half of real
  accessibility problems
- No load or performance testing
- E2E covers two viewports, not all seven the spec lists
- No mutation testing, so test quality is not itself measured
- No CI pipeline configured

## Adding a test

Business rule → `tests/domain/`, no renderer.
AI behaviour → `tests/ai/`, stub `fetch` with `vi.stubGlobal`.
Component → `tests/components/`, use `renderWithWorkspace` from `tests/helpers/render.tsx`
and add an axe assertion.
User journey → `e2e/`, extend the stub provider if a new AI shape is needed.
