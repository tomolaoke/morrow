# Feature Integrations & Implementations

Every major feature: what it is for, how it is built, which files matter, the technical
decisions behind it, and what it does not do.

Only implemented behaviour is documented here.

**Capstone vs. post-capstone.** Everything in this file is implemented and real. Features
below are all part of, or exceed, the Week 8 capstone brief — Supabase auth/RLS scaffolding
included, even though it goes past what Week 8 required (see
[POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md) for the explicit boundary and for
work that is planned but **not** implemented). If a section here describes auth, cloud
sync scaffolding, or Community-as-local, treat it as "built ahead of schedule," not as a
capstone requirement.

---

## 1. Inbox — ingestion and the intelligence feed

**Purpose.** The single entry point for information, and the place that makes the
transformation from information to understanding visible — not just a form.

**Implementation.** A composer accepts pasted text, any number of attached files, or
both. Files go to `POST /api/extract`, server-side because document parsing (PDF via
`unpdf`, DOCX via `mammoth`, XLSX/XLS via `xlsx`) is a Node concern with no business in
the client bundle. Plain text, Markdown, CSV, JSON, XML and HTML are decoded directly.
Photographed/scanned images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.tiff`)
are read via OCR.space's free-tier API when `OCR_SPACE_API_KEY` is configured — optional,
gated the same way Groq's key is (`lib/ocr/config.ts` mirrors `lib/ai/config.ts`'s
"return `null` when unconfigured" pattern), so the feature degrades to the previous
honest "can't read this yet" behaviour with zero risk when the key isn't set.

Each attached file becomes its own Source, analyzed independently — bundling several
files into one blob would let a quote from one document ground a commitment about
another, since evidence grounding checks a quote against a single source's text. Typed
text still combines with a single attached file (unchanged prior behaviour); with two or
more files it becomes its own separate item. `classifyFile()` accepts anything that
is not audio or video: known formats get real extraction, everything else is captured as
a Source with an honest "can't read this yet" state rather than being refused.

Below the composer, **"What Morrow has understood"** lists recently analyzed sources as
intelligence cards — source, why it matters (the real summary), what was detected (real
commitments with type and due-date badges), and where to go next. Every field is data the
pipeline already produced; nothing is generated for this display.

The order matters throughout: **a Source is created and persisted before analysis runs.**
If the AI then fails, the content is already safe and the failure is retryable.

**Key files.** `app/(app)/inbox/page.tsx`, `app/api/extract/route.ts`,
`components/inbox/intelligence-item.tsx`, `lib/domain/sources.ts`,
`lib/domain/queries.ts` (`getRecentlyAnalyzedSources`), `lib/validation/requests.ts`,
`lib/ocr/client.ts`, `lib/ocr/config.ts`, `components/sources/ocr-badge.tsx`

**Decisions.**
- Extension-first file classification, MIME as fallback: browsers report `.md`
  inconsistently.
- The file input's `accept` attribute is unrestricted (`*/*`) so the OS picker never
  filters out a format Morrow will happily accept and store — the server, not the
  picker, is the real gatekeeper.
- A 5MB-per-file upload cap and a 24,000-character analysis cap, enforced server-side and
  mirrored in the UI with a live counter.
- Titles are derived from the first non-empty line when the user does not supply one,
  because notices lead with their subject. Truncation happens on a word boundary.

**Limitations.** OCR covers standalone images only — a scanned/image-only PDF still goes
through the direct PDF parser and produces nothing, since it does not fall back to OCR.
Without `OCR_SPACE_API_KEY` configured, images are captured but not read — the UI says so
rather than pretending. Voice and email ingestion are not implemented. OCR-derived text
also weakens evidence grounding's guarantee (see section 4, below) — this is disclosed
with a provenance badge, not silently accepted.

---

## 2. AI analysis

**Purpose.** Turn a document into structured, actionable data. The heart of the product.

**Implementation.** `POST /api/analyze` validates the request, calls Groq in JSON mode
with the versioned analysis prompt, and pushes the response through the validation
pipeline. On a schema failure the validation error is fed back to the model for exactly
one repair attempt; a second failure returns a typed error.

The current date is passed into the prompt so relative deadlines ("within 14 days")
resolve deterministically rather than against whatever the model assumes today is.

**Key files.** `lib/ai/analyze.ts`, `lib/ai/prompts/analyze-source.ts`,
`lib/ai/groq.ts`, `lib/ai/config.ts`, `app/api/analyze/route.ts`

**Decisions.**
- Plain `fetch` against Groq's OpenAI-compatible endpoint. A vendor SDK would add weight
  for two endpoints' worth of surface.
- Temperature 0.1: extraction should be reproducible, not creative.
- The model name lives in `lib/ai/config.ts` and is overridable by `GROQ_MODEL`. No
  component knows it.
- Prompt version strings are stored with every analysis, so a result can always be traced
  to the instructions that produced it.

**Limitations.** One repair attempt, not a retry loop. Very long documents must be split.
No streaming on the analysis path — it returns once, complete.

---

## 3. Structured output and validation

**Purpose.** Make it impossible for unvalidated model output to become application state.

**Implementation.** Four stages:

```
model JSON -> coerceAnalysisShape -> AnalysisResultSchema (Zod) -> applyBusinessValidation
```

`coerceAnalysisShape` repairs *container* shape only: a missing array, evidence returned
as a bare string, `due_date` instead of `dueAt`, a confidence returned as `90` rather than
`0.9`, a result nested under one wrapper key. It never invents content.

`AnalysisResultSchema` rejects hard. Unknown enum values fail. Unparseable dates fail.
Negative amounts fail. Date-only values are normalised to full ISO timestamps.

`applyBusinessValidation` enforces what the schema cannot express — principally evidence
grounding — and reports how many quotes were dropped.

**Key files.** `lib/validation/analysis.ts`, `tests/validation/analysis.test.ts`

**Decisions.**
- Coercion and validation are deliberately separate functions with a firm boundary:
  reshape what was said, never supply what was not.
- An unparseable date is dropped rather than guessed. A wrong deadline is worse than a
  missing one.
- Caps on array lengths and string sizes stop a runaway response from bloating storage.

**Limitations.** The schema encodes one model's output shape; a very different model may
need coercion rules added.

---

## 4. Evidence and provenance

**Purpose.** Let the user check the AI's work. The product's trust mechanism.

**Implementation.** Every commitment and attention item carries verbatim quotes. Each
quote is verified against the source text by `isEvidenceGrounded()`: exact substring match
after whitespace and smart-quote normalisation, falling back to 85% word overlap so a
reflowed or trimmed quote still passes while an invented sentence does not.

Ungrounded quotes are removed. The card then shows **"Evidence unavailable"**.

Each commitment also stores its `sourceId` permanently, so provenance survives every
status change. On both the Actions and Sources pages, "Created from" / a
Captured → Understood → Actions chain (`components/sources/chain-stage.tsx`) makes that
relationship visible without a click, not just recoverable after one — a small dot-and-
label indicator, decorative dot `aria-hidden`, real meaning always in the text beside it.

**Key files.** `lib/validation/analysis.ts`, `components/actions/commitment-card.tsx`,
`components/sources/source-card.tsx`, `components/sources/chain-stage.tsx`,
`app/(app)/sources/[id]/page.tsx`

**Decisions.**
- Collapsed by default. Expanded, five cards became a wall of quotes and the actions
  themselves disappeared. The confidence label stays visible so the user can judge
  whether to look.
- Confidence is shown as a coarse label (High / Medium / Low), not a percentage. A
  model's self-reported `0.87` does not deserve two significant figures.
- Absence is displayed, never filled in.
- The Sources list and detail page distinguish every real analysis state (not yet
  analyzed, analyzing, analyzed, failed, and not-extractable) rather than collapsing them
  into a generic "pending" — each gets its own honest message. A source with nothing
  extractable no longer offers an "Analyze" button that would just round-trip to a
  validation error.

**Limitations.** Grounding is textual, not semantic: a quote assembled from real fragments
of the document in a misleading order could pass. For an OCR-derived source, grounding is
also weaker in a specific way worth naming: it checks a quote against OCR's *reading* of
the image, not the image itself, so an OCR misread (`38,400` read as `3B,4OO`) passes
grounding exactly as cleanly as a correct read — grounding proves the model didn't invent
the quote, not that the quote matches what the document actually said. Rather than leave
that invisible, every source with `extractionMethod: "ocr"` — and every commitment
derived from it — carries a visible "Read from a photo — check figures" badge
(`components/sources/ocr-badge.tsx`), on the source card, the source detail page, and the
commitment card's "Created from" line.

---

## 5. Actions

**Purpose.** Extracted commitments as real, manageable application state.

**Implementation.** Four statuses (`open`, `completed`, `snoozed`, `dismissed`) with
transitions implemented once in `lib/domain/commitments.ts`. Every transition is a pure
function returning a new record with consistent timestamps; the UI never assembles one
itself.

Snoozing sets a resurface time, and a snoozed commitment reports its temporal position
against that time — so snoozing genuinely removes it from Today rather than just relabelling
it. Once the snooze elapses, the commitment becomes active again automatically.

**Key files.** `lib/domain/commitments.ts`, `components/actions/commitment-card.tsx`,
`app/(app)/actions/page.tsx`, `tests/domain/commitments.test.ts`

**Decisions.**
- Completing cancels a pending snooze; dismissing never sets a completion time. These
  invariants live in the transition functions, so they cannot drift between call sites.
- Urgency sort is total and stable — bucket, then priority, then due date, then title —
  so list order does not shuffle between renders.
- Every action control carries an explicit `aria-label` naming its commitment.

**Limitations.** Snooze is one day, fixed. Commitments cannot be created or edited by
hand; they only come from analysis or an imported workflow.

---

## 6. Temporal logic

**Purpose.** Decide what is urgent, deterministically.

**Implementation.** `getTemporalBucket()` returns `overdue | today | tomorrow |
this_week | upcoming | no_date`. Day differences are computed by dividing before
rounding, so DST transitions do not shift a bucket.

**The AI extracts the date; the application decides the status.** No component computes
`date < new Date()`.

**Key files.** `lib/domain/dates.ts`, `tests/domain/dates.test.ts`

**Decisions.**
- "This week" is days 2–7, so it never overlaps today or tomorrow.
- Buckets are whole calendar days: 9am when it is 2pm is still "today", not overdue.
- Pages read the clock during render, after the workspace has loaded — a point only
  reachable on the client, so there is no hydration mismatch and no `setState` in an
  effect.

**Limitations.** Local timezone only; no recurrence.

---

## 7. Streaming chat

**Purpose.** Conversational access to the workspace.

**Implementation.** `POST /api/chat` streams real Groq tokens as SSE. The client parses
frames incrementally, handling frames split across chunks. `useMorrowChat` separates
`thinking` (before the first token) from `streaming` (after), which is what makes the
first-token transition visible.

Stop aborts the request; the client races `reader.read()` against an explicit abort
promise so the partial answer is committed immediately rather than after the next token.
Partial text is kept and labelled as stopped. Errors arriving mid-stream travel in-band,
because the response headers are already committed.

**Key files.** `app/api/chat/route.ts`, `lib/ai/groq.ts`, `lib/api/client.ts`,
`components/ai/use-morrow-chat.ts`, `app/(app)/ask/page.tsx`

**Decisions.**
- No timer-simulated typing anywhere in the path.
- Stopping is not an error state. It produces a real, preserved, partial answer.
- Retry drops the failed assistant turn first, so a transcript never holds two answers to
  one question.
- The transcript is `role="log"` with `aria-live="polite"`, and auto-scroll respects
  `prefers-reduced-motion`.

**Limitations.** History is capped at 10 turns. Conversations are not titled or
separable — there is one thread.

---

## 8. AI tools and context selection

**Purpose.** Ground answers in real data without shipping the whole workspace to a model.

**Implementation.** Read-only tools (`getTodayActions`, `getUpcomingDeadlines`,
`getOpenPayments`, `getRecentSources`, `searchSources`, `searchCommitments`, `getSource`)
are implemented once in `lib/domain/queries.ts` and exposed through `lib/ai/tools.ts`.
Tool execution is pure and synchronous, so the whole path is testable with no network.

Because the workspace lives in the browser, selection runs client-side: keyword rules
classify the question into an intent, the intent maps to tool calls, and the results
become a compact payload. The route re-validates it and enforces a size cap.

**Key files.** `lib/ai/tools.ts`, `lib/ai/context.ts`, `lib/domain/queries.ts`,
`lib/validation/requests.ts`

**Decisions.**
- **No mutation tools exist.** This is what makes "the AI cannot claim it changed
  something" structural rather than a prompt instruction.
- Deterministic keyword routing, not embeddings. Tens of records, and a rule you can read
  beats a similarity score you cannot debug. The UI shows which rule fired.
- Due dates are pre-formatted into labels ("Yesterday", "In 4 days") so the model never
  recomputes a date.
- Raw source text is sent only when no summary exists to stand in for it.

**Limitations.** Keyword routing can misclassify an unusually phrased question; it falls
back to search, which is usually adequate.

---

## 9. Local persistence

**Purpose.** A usable workspace with no account, no server and no cost.

**Implementation.** `WorkspaceRepository` is the only persistence contract the UI knows.
`IndexedDbRepository` (via `idb`) is the default; `MemoryRepository` serves tests and
browsers where storage is unavailable. The provider holds state in memory for instant
rendering and writes through on every mutation.

**Key files.** `lib/storage/repository.ts`, `lib/storage/indexeddb.ts`,
`lib/storage/memory.ts`, `components/workspace/workspace-provider.tsx`

**Decisions.**
- IndexedDB over localStorage: sources are tens of kilobytes, writes are async, and the
  5MB localStorage ceiling is reachable in normal use.
- Batch writes run in one transaction, so a partial batch cannot be persisted.
- Failed writes surface a banner saying the change is visible but not saved — silence
  would be worse.
- When storage is unavailable the app still works and says so, rather than degrading
  invisibly.
- Both implementations are held to one shared contract test suite.

**Limitations.** One browser, one device. No sync, no server backup. Export is JSON-only
and there is no import yet.

---

## 10. Community

**Purpose.** Reusable checklists for situations that repeat.

**Implementation.** Four bundled workflow templates plus anything the user publishes.
Importing one creates a real Source whose content is the checklist, and real commitments
for each step — the same pipeline as any other source, so provenance and the action UI
work unchanged with no special-case state.

**Key files.** `lib/domain/workflows.ts`, `app/(app)/community/page.tsx`

**Decisions.**
- Not a social network: no follows, likes, feeds or profiles. Browse, use, publish.
- Imported steps carry confidence `1` because nothing was inferred — the user chose them.
- The page states plainly that publishing is local to the browser.

**Limitations.** No sharing between users. No server, no accounts, no moderation. Bundled
templates are authored content shipped with the app, labelled as such — not fabricated
user activity.

---

## 11. Responsive design

**Purpose.** Genuine usability from 320px upward.

**Implementation.** Persistent sidebar at `lg` and above; below that a top bar and a modal
drawer with a hand-built focus trap, Escape handling, focus restoration and scroll lock.
Controls meet a 44px touch target via `min-height`. `overflow-x: hidden` on the body
prevents the horizontal scroll the spec calls out at 320px.

**Key files.** `components/app-shell/app-shell.tsx`, `app/globals.css`

**Decisions.**
- The drawer derives its open state from the route it was opened on, so browser
  back/forward closes it without an effect.
- No component library, so the dialog pattern is implemented directly and correctly.

**Limitations.** Tested at 390px and desktop in the E2E suite; other widths verified
manually.

---

## 12. Accessibility

**Purpose.** WCAG 2.1 AA.

**Implementation.** Semantic HTML, one `h1` per page, labelled landmarks, a skip link,
`aria-current` on the active nav item, `aria-expanded`/`aria-controls` on disclosures,
`role="radiogroup"` for the Actions filter, `role="log"` with `aria-live` for the
transcript, `aria-busy` on loading buttons, and a visible two-tone focus ring that is
never removed. Colour never carries meaning alone — every badge states its status in
text. `prefers-reduced-motion` is honoured globally.

axe-core runs against rendered components in the test suite and fails on any serious or
critical violation.

**Key files.** `app/globals.css`, `components/ui/*`, `tests/helpers/axe.ts`

**Decisions.**
- Explicit `aria-label`s on action controls, after discovering that concatenating visible
  text with an `sr-only` span produces names like `"CompletePay electricity bill"`.
- Skeletons are `aria-hidden`; the surrounding region announces loading instead.
- Icons are always `aria-hidden`, with meaning carried by adjacent text.

**Limitations.** No full screen-reader pass with NVDA or VoiceOver. Automated tooling
catches roughly half of real accessibility problems.

---

## 13. Error handling

**Purpose.** Every failure tells the user what happened, whether their data survived, and
what to do next.

**Implementation.** `ErrorState` takes those three as *required* props, so an error cannot
be rendered without answering all three. Server errors use one envelope
(`{ error: { code, message } }`) with user-facing messages defined centrally in
`lib/api/responses.ts`; provider text and stack traces stay in the logs.

Covered states: empty, loading, streaming, network failure, AI unavailable, invalid AI
structure, empty AI result, unsupported/oversized/unreadable file, persistence failure,
and unavailable storage.

**Key files.** `components/ui/states.tsx`, `lib/api/responses.ts`, `app/error.tsx`

**Decisions.**
- Making the three questions required props was the whole design. It is why there is no
  "Something went wrong" anywhere in this codebase.
- A route-level error boundary states that the workspace is untouched, which is true —
  a render crash cannot damage IndexedDB.

**Limitations.** No retry-with-backoff on the analysis path; retry is user-initiated.

---

## 14. Testing

**Purpose.** Evidence that the rules hold.

**Implementation.** 223 Vitest tests across domain logic, validation, the AI pipeline, the
OCR client, context selection, storage and components — including axe assertions.
Playwright covers the critical journey, the streaming start/stop/preserve/resend flow, and
a full-page accessibility audit (`@axe-core/playwright`, 9 routes × desktop/mobile) — all
against a production build and a local stub AI provider; 40 E2E tests total, currently
40/40 passing.

**Key files.** `tests/`, `e2e/`, `vitest.config.mts`, `playwright.config.ts`

**Decisions.**
- Only the AI *provider* is stubbed in E2E. Route handlers, validation, streaming and
  storage are the real implementations.
- Both repository implementations run the same contract suite.
- Fixed clocks throughout the temporal tests.
- The stub's evidence quotes are drawn from the submitted text, so grounding is exercised
  honestly rather than bypassed.

**Limitations.** No visual regression testing. No load testing. E2E covers two viewports.
As the persistence bug showed, a green suite is evidence, not proof.
