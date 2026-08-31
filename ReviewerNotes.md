# Reviewer Notes

Morrow is a standalone **Frontend AI Engineering Week 8 capstone**. It is not an
extension of an earlier project and shares no code with one. Everything here was built
for this submission.

---

## Fastest way to evaluate it

```bash
npm install
npm run dev
```

Open http://localhost:3000, go to **Today**, and click **Load demo workspace**.

That populates five clearly-labelled fictional documents — an electricity bill, an
employment offer, an interview invitation, a renewal notice and an invoice — with their
analyses already computed. **This works without an API key**, so you can evaluate the
domain logic, temporal grouping, evidence display, action management, persistence,
responsiveness and accessibility immediately.

To evaluate the live AI, add a free Groq key to `.env.local`:

```
GROQ_API_KEY=your_key_here
```

Then paste any bill or contract into the Inbox and press Analyze.

**To evaluate streaming without a key**, run the E2E suite — it runs the real streaming
path against a local stub provider:

```bash
npm run test:e2e:install
npm run test:e2e
```

---

## Rubric mapping

### Real-world problem

Consequential obligations arrive buried in ordinary documents, and the cost of missing
one is concrete: a late fee, a disconnection, a contract term noticed too late. Morrow
extracts them.

The demo data is drawn from that reality — an asymmetric notice period, an IP clause
covering work made outside working hours, an auto-renewal with a 24-hour cancellation
window. These are the things people actually miss.

### Meaningful AI integration

The AI is the product, not a feature bolted onto one. Without it there is nothing between
a document and a todo list.

It is also used in a bounded, engineered way rather than as a chat box:

- Structured extraction into a typed domain model, not prose
- Output validated in four stages before it can become state
- Evidence verified against the source, so the model cannot fabricate its own proof
- Read-only tool architecture that makes false state claims structurally impossible
- Deterministic context selection instead of dumping the workspace at the model

`lib/ai/` and `lib/validation/analysis.ts` are the files worth reading.

### Structured AI output

`AnalysisResultSchema` (Zod) in `lib/validation/analysis.ts`. Unknown enums and
unparseable dates are rejected outright rather than coerced. One repair attempt feeds the
validation error back to the model; a second failure surfaces a typed error.

Tests: `tests/validation/analysis.test.ts`, `tests/ai/analyze.test.ts`.

### Streaming

Real Groq token streaming over SSE, end to end. Nothing is simulated with a timer.

Implemented: thinking state, first-token transition, token streaming, stop, partial-response
preservation, input re-enable, multiple turns, retry after failure, and error states.

Tests: `tests/components/chat-streaming.test.tsx` (7 tests) and `e2e/streaming.spec.ts`.
The stop → preserve → resend flow from FE-06 is covered in both.

### Accessible frontend

Semantic HTML, one `h1` per page, skip link, visible focus never removed, `aria-current`
on the active nav item, labelled disclosures, `role="radiogroup"` filters, a `role="log"`
live-region transcript, a hand-built focus-trapped drawer, and `prefers-reduced-motion`
honoured globally. Colour never carries meaning alone.

axe-core runs in the test suite and fails on serious or critical violations
(`tests/helpers/axe.ts`) — that scans one rendered component in isolation. There is also
a full-page audit (`e2e/accessibility-audit.spec.ts`) that injects `@axe-core/playwright`
into 9 real, fully-rendered routes against a production build: **18/18 passing, zero
WCAG 2.1 AA violations**, after real violations found and fixed across two passes — a
heading-order skip, two missing `<main>` landmarks, and links relying on color alone.
Detail in `TESTING.md`.

Worth reading honestly rather than skipping past: a batch of "18/18 passing" claims from
an earlier pass turned out to have never actually tested dark mode, because the audit
browser's default color-scheme preference resolves Morrow's "system" theme to light in
headless Chrome. Pinning two pages to an explicit dark theme for a visual redesign made
the same audit hit real dark-mode CSS for the first time, and it immediately found three
contrast bugs that had been sitting there the whole time. The fix wasn't just patching the
colors — it was noticing that a passing test suite had a blind spot, which is a more
useful thing for a reviewer to see than a suite that had simply never found anything.

Honest caveat: still no manual screen-reader pass. Automated tooling — even a full-page
audit — catches roughly half of real accessibility problems.

### Responsive design

Sidebar plus workspace on desktop; top bar and modal drawer below `lg`. 44px touch
targets. `overflow-x: hidden` prevents horizontal scroll at 320px. The E2E suite runs at
both desktop and 390px.

### Resilience and error handling

`ErrorState` requires three props — what happened, whether the data survived, what to do
next — so an incomplete error cannot be rendered. There is no "Something went wrong" in
this codebase.

The most important resilience decision: **the Source is persisted before analysis runs**,
so an AI failure never loses the user's content. `e2e/critical-journey.spec.ts` tests
exactly this by forcing a provider failure.

### Testing

223 Vitest tests plus 40 Playwright E2E tests (desktop + mobile), all currently passing.
Domain logic, validation, AI pipeline and failure mapping, context selection, both storage
implementations against one contract suite, the OCR client's success/failure/retry
classification against a mocked `fetch`, and components with axe assertions.

E2E stubs only the AI provider; route handlers, validation, streaming and storage are
real, and it runs against a production build. A dedicated full-page accessibility audit
(18/18 routes, see above) and real Lighthouse runs (landing/sign-in/Today, desktop +
mobile) — see `TESTING.md` for every number.

### Performance

Landing page is a server component with no client JavaScript beyond hydration for
interactive pieces. Real Lighthouse runs against a production build this session:
landing desktop 99/100/100/100, landing mobile 82/100/100/100 (Performance/Accessibility/
Best Practices/SEO) — see `TESTING.md` for the full table. No component library, no icon
package, no date library, no state-management library, no AI SDK — all hand-rolled where
the need was small.

### Production deployment

Vercel, no database required for the capstone-scope product. `GROQ_API_KEY` is the only
variable strictly needed. The production build was verified to succeed locally this
session; the actual Vercel deploy was intentionally left for the user to run themselves —
see `DeploymentChecklist.md` for real, current PASS/FAIL/NOT-YET-VERIFIED status.

### Documentation

README, EngineerDiary, FeatureIntegrations&implementations, Non-technical-breakdown,
ReviewerNotes, DeploymentChecklist, Reflection, and `docs/` covering architecture, AI
architecture, security, testing, accessibility, product and roadmap.

---

## What is deliberately not built

Stated so you do not go looking. Note: since this section was first written, real
Supabase auth/RLS scaffolding has been added to the repository — it is genuinely present
in the tagged release but is **post-capstone work**, not part of what Week 8 required or
what the capstone's own test suite exercises. See `POST_CAPSTONE_ROADMAP.md`.

- **No cloud sync wired up.** Auth exists; a signed-in user's workspace does not yet sync
  across devices. One browser, one device, for the capstone-scope product.
- **No MongoDB.** The spec named MongoDB Atlas + Mongoose. The repository interface it
  would implement exists and is exercised by two implementations under one contract
  test, but no ORM is installed — it would be ~10MB serving no code path in a local-first
  build. Reasoning is in `EngineerDiary.md`; the deviation is flagged in the README.
- **OCR is optional and image-only.** PDF, DOCX, XLSX/XLS, TXT, MD, CSV, JSON, XML and
  HTML are all parsed directly. Photographed/scanned images are read via OCR.space's free
  tier when `OCR_SPACE_API_KEY` is set — without it, images are still captured and
  explained honestly as unreadable, same as any other unsupported format. A
  scanned/image-only PDF still produces nothing; OCR only runs for standalone images.
  See the README's "OCR for photographed documents" section for the trust trade-off this
  introduces and how it's disclosed (a visible provenance badge on OCR-sourced data).
- **Community is local.** Publishing saves to your browser; nobody else can see it, and
  the page says so.
- **Rate limiting is in-process.** Per-instance on serverless — a guard against request
  storms, not a security control. Documented in `docs/security.md`.

Nothing marked unimplemented appears in the UI as though it works.

---

## Two things worth looking at specifically

**Evidence grounding** (`isEvidenceGrounded` in `lib/validation/analysis.ts`). Asking a
model for a supporting quote is easy and nearly worthless on its own, because a model
that hallucinates a deadline will hallucinate a quote for it. Morrow searches the source
for every quote and drops the ones that are not there, showing "Evidence unavailable"
instead. Try it: paste a document, then check that every quote shown really appears in it.

**The state-updater bug** (`EngineerDiary.md`). Completing an action updated the screen
but never wrote to IndexedDB, so it vanished on reload — and the component tests asserting
persistence *passed*, because `act()` masked the race. It was found by clicking the button
in a real browser and reloading. It is written up rather than quietly fixed, because the
lesson is the point: a green suite is evidence, not proof.

**The OCR provenance badge** (`components/sources/ocr-badge.tsx`). Adding OCR support for
photographed bills looked, at first, like a pure win against evidence grounding — now a
figure has a source quote *and* the quote is verified against the source text. But the
verification is against OCR's *reading* of the image, not the image itself, and a misread
digit passes that check exactly as cleanly as a correct one. The honest fix wasn't a
smarter OCR call — it's making that specific gap visible wherever OCR-derived data
appears, rather than letting a scanned receipt's total look exactly as trustworthy as a
number parsed straight out of a PDF. Same instinct as evidence grounding itself, applied
one layer further out.
