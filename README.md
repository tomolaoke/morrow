# Morrow

**Turn information into action.**

> **Week 8 Capstone Milestone** — tagged `morrow-v1.0.0-capstone`. See
> [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md) for exactly what was required and verified,
> and [POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md) for work that exists in this
> repository but goes beyond the capstone brief (auth, RLS, cloud scaffolding). Do not
> read anything past those two documents as capstone-required.

Morrow reads the documents, messages and notices you receive, and extracts the things
you actually have to do about them — deadlines, payments, decisions and follow-ups —
with the quote from your document that justifies each one.

---

## The problem

Important obligations arrive buried inside ordinary documents. A due date is in
paragraph four of a bill. A three-month notice period is in clause 3 of a contract. A
subscription renews automatically unless you cancel 24 hours beforehand.

Nothing is hidden, exactly. It is just buried, and the cost of missing it is real:
a late fee, a disconnection, an obligation you did not realise you had signed up for.

Existing tools do not close this gap. A summarizer tells you what a document says.
A todo app requires you to already know what to write down. Morrow does the step in
between: it reads the document and produces the actions.

## Target users

People who receive a steady stream of consequential documents and have no back office:
freelancers and contractors, small business owners, people managing a household's bills
and renewals, and anyone about to sign something they have not read closely enough.

---

## What actually works

| Feature | Status |
|---|---|
| Multi-file upload — any number of files in one selection, each its own source | Working |
| Any file format except audio/video accepted; text/PDF/DOCX/XLSX/XLS/CSV/JSON/XML/HTML extracted directly, legacy/unrecognised formats captured honestly as unreadable-yet | Working |
| Photographed and scanned documents (bills, receipts, screenshots) read via OCR — optional, gated on `OCR_SPACE_API_KEY`; without it, images are captured and explained the same as any other unreadable format | Working (optional) |
| OCR-sourced text is marked with a visible "Read from a photo — check figures" badge on the source and every commitment it produced, since evidence grounding cannot catch an OCR misread | Working |
| AI analysis into structured commitments | Working |
| Schema + business validation of AI output | Working |
| Evidence: verbatim quotes, verified against the source | Working |
| Actions: complete, reopen, snooze, dismiss, with prominent source provenance | Working |
| Temporal grouping (overdue / today / tomorrow / this week / upcoming) | Working |
| Today: a deterministic "Morrow's read on your day" insight — not a live model call, so it works instantly and with no API key | Working |
| Inbox: an intelligence feed showing what Morrow has understood from each source, not just an upload form | Working |
| Sources: a Captured → Understood → Actions chain shown per source, in every analysis state | Working |
| Ask Morrow: streaming chat grounded in your workspace, holds ordinary conversation, responds in whatever language you use | Working |
| Stop generation, with the partial answer preserved | Working |
| Source detail: summary, attention items, questions, original text | Working |
| Local-first persistence in IndexedDB | Working |
| Light and dark themes, with a System option, persisted | Working |
| Currency preference (11 currencies, USD default) — display-only, never converts a source's own extracted amount | Working |
| Settings: grouped into Appearance / Regional / Data / Privacy / About | Working |
| Community workflow templates: browse, use, publish | Working, local to your browser |
| Demo workspace | Working, no API key needed |
| Export workspace as JSON | Working |
| Accounts, sync, sharing between devices | **Not implemented** |
| OCR / scanned documents / photographed receipts | **Not implemented** |
| Email or calendar ingestion | **Not implemented** |
| Per-action detail route (`/actions/[id]`) | **Not implemented** — every field it would show (status, due, source, evidence) is already on the action card in place; see FeatureIntegrations for the scoping reasoning |

Anything marked "not implemented" is absent from the interface too. There are no
buttons that look functional but are not.

---

## Architecture

```
Browser (the workspace lives here)
  React app  ->  WorkspaceProvider (in-memory, instant)
                   |  write-through
                   v
                 WorkspaceRepository (interface)
                   +-- IndexedDbRepository   default
                   +-- MemoryRepository      tests, and private-browsing fallback

Server (Next.js route handlers, stateless)
  POST /api/extract   file  -> plain text          (unpdf / mammoth / xlsx, or OCR.space for images)
  POST /api/analyze   text  -> AnalysisResult      (Groq + Zod + grounding)
  POST /api/chat      turns -> SSE token stream    (Groq)
```

The server stores nothing. Your sources, commitments and conversations never leave your
browser except as the text sent to Groq for processing at the moment you ask for it.

```
app/                 routes; (app) group is the workspace shell
components/          UI, organised by feature
lib/domain/          business rules — dates, commitments, queries, sources
lib/ai/              config, prompts, provider client, tools, context selection
lib/ocr/             OCR.space client and config — optional, gated on OCR_SPACE_API_KEY
lib/validation/      Zod schemas and business validation
lib/storage/         repository interface and implementations
lib/api/             typed client, error envelope, rate limiting
tests/               Vitest unit, integration and component tests
e2e/                 Playwright specs and the stub AI provider
docs/                architecture, AI, security, testing, accessibility, product, roadmap
```

Business rules live in `lib/domain/` and nowhere else. No component decides what
"overdue" means; `getTemporalBucket()` does, and it is unit-tested.

---

## AI architecture

**Model.** Groq, called over its OpenAI-compatible REST API with `fetch` — no vendor
SDK. Default `llama-3.3-70b-versatile`, overridable with `GROQ_MODEL`. All configuration
is in `lib/ai/config.ts`, which is `server-only`.

**Prompts.** Versioned constants in `lib/ai/prompts/`. The analysis prompt forbids
inventing facts, requires verbatim evidence, requires ISO dates, and instructs the model
to omit anything the source does not support rather than guess. The version string is
stored with every analysis, so any result can be traced to the instructions that
produced it.

**Structured output.** JSON mode, then a four-stage gate:

```
model JSON -> shape coercion -> Zod schema -> business validation -> application state
```

Shape coercion fixes container-level quirks only (a missing array, evidence returned as
a bare string, a confidence returned as a percentage). It never invents a value. The Zod
schema rejects unknown enum values and unparseable dates outright — a wrong deadline is
worse than no deadline. If validation fails, the error is fed back to the model for one
repair attempt; a second failure becomes a typed error the UI explains.

**Evidence grounding.** Every quote the model returns is checked against the source text.
Quotes that cannot be found are dropped, and the card shows "Evidence unavailable"
instead. The model cannot fabricate its own proof.

**Streaming.** Real provider token streaming over SSE, from Groq through the route
handler to the browser. Nothing is simulated with a timer. Stopping aborts the upstream
request and keeps whatever had already arrived.

**Tools and context.** The AI layer exposes read-only tools (`getTodayActions`,
`getUpcomingDeadlines`, `getOpenPayments`, `searchSources`, `searchCommitments`,
`getSource`) implemented once in `lib/domain/queries.ts`. There are deliberately no
mutation tools, which makes it structurally impossible for the model to claim it changed
your workspace. Because the workspace lives in the browser, context selection runs
client-side in `lib/ai/context.ts`: deterministic keyword routing picks a small relevant
slice and only that slice is sent. The whole workspace is never transmitted.

See [`docs/ai-architecture.md`](docs/ai-architecture.md) for detail.

---

## OCR for photographed documents

Optional, gated on `OCR_SPACE_API_KEY`. When set, `POST /api/extract` routes image
uploads (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`, `.tiff`) through
[OCR.space](https://ocr.space/ocrapi)'s free-tier API instead of marking them
unextractable. `lib/ocr/client.ts` is a small, dependency-free client mirroring
`lib/ai/groq.ts`'s shape; `lib/ocr/config.ts` returns `null` when unconfigured, the same
pattern `getAiConfig()` uses for Groq.

A provider failure that is worth retrying (timeout, 5xx, rate limit) surfaces as a real
error the client's retry affordance can act on. A provider *answer* that just means "no
text here" (an unreadable or too-small image) is not an error — the file is still
captured as a source, exactly like any other unextractable upload, with a reason string
explaining why.

**The trust gap this opens, and how it's closed.** Evidence grounding checks that every
AI-quoted sentence appears in the source text — but for an OCR'd image, the "source
text" is already OCR's interpretation of the image, not the image itself. A misread
digit (`38,400` read as `3B,4OO`) would still pass grounding, because grounding only
proves the model didn't invent the quote, not that the quote matches the original
document. Sources extracted this way carry `extractionMethod: "ocr"`, and every place
that provenance matters — the source card, the source detail page, and every commitment
that came from it — shows a visible "Read from a photo — check figures" badge, so an
OCR-derived figure is never presented with the same unqualified confidence as a direct
PDF parse.

---

## Environment variables

Copy `.env.example` to `.env.local`:

```bash
GROQ_API_KEY=        # required for AI features. Free key: https://console.groq.com/keys
GROQ_MODEL=          # optional, defaults to llama-3.3-70b-versatile
GROQ_BASE_URL=       # optional, used by the E2E suite to point at a local stub
OCR_SPACE_API_KEY=   # optional, enables OCR for photographed documents. Free key: https://ocr.space/ocrapi/freekey
```

Both keys are read only in `server-only` modules and never reach the browser. There is no
`NEXT_PUBLIC_` equivalent for either, deliberately.

Without `GROQ_API_KEY` the app still runs: navigation, the demo workspace, actions and
storage all work, and the AI surfaces show a clear "not configured" message rather than
failing obscurely. Without `OCR_SPACE_API_KEY`, images are still accepted and saved as
sources — Morrow just says plainly it can't read them yet, the same as any other
unrecognised format.

## Local development

```bash
npm install
npm run dev
```

Then open http://localhost:3000. Click **Load demo workspace** on Today to see the
product populated without needing a key.

## Testing

```bash
npm test           # Vitest: unit, integration, component, accessibility
npm run test:e2e   # Playwright: critical journey and streaming (stubbed provider)
```

The E2E suite runs against a local stub AI provider (`e2e/stub-provider.mjs`) and a
production build, so it is deterministic, offline and costs nothing. Only the provider is
stubbed — the route handlers, validation, streaming and storage under test are the real
ones. 11 specs run at desktop and 390px.

Playwright uses your installed Chrome by default. To use its own pinned browser instead:

```bash
npm run test:e2e:install
PLAYWRIGHT_USE_BUNDLED=1 npm run test:e2e
```

## Build

```bash
npm run typecheck
npm run lint
npm run build
npm run verify     # all of the above, plus tests
```

## Deployment

Vercel:

1. Push the repository to GitHub.
2. Import it in Vercel. The framework preset is detected automatically.
3. Add `GROQ_API_KEY` as an environment variable (Production and Preview). Optionally add
   `OCR_SPACE_API_KEY` to enable photographed-document reading.
4. Deploy.

No database is required. See [`DeploymentChecklist.md`](DeploymentChecklist.md).

---

## Limitations

Stated plainly, because pretending otherwise would be worse than the limitation.

- **No accounts, no sync.** The workspace lives in one browser. Clearing site data
  deletes it. There is no sharing between devices or people.
- **The AI can be wrong.** It is a language model reading a document. Evidence quotes
  exist so you can check its work — use them, especially for money and legal terms.
- **Scanned/image-only PDFs still produce nothing.** OCR only runs for standalone image
  uploads (`.png`, `.jpg`, `.webp`, ...), gated on `OCR_SPACE_API_KEY`. A PDF that is a
  scan of a document rather than real text goes through the direct PDF parser, which
  finds no extractable text and says so — it does not fall back to OCR. Photographing the
  page instead of uploading the scanned PDF works around this today.
- **Rate limiting is per-instance.** `lib/api/rate-limit.ts` uses in-process memory, so
  on serverless each instance counts separately. It guards against accidental request
  storms, not determined abuse.
- **Community is local.** Publishing a workflow saves it to your browser. Nobody else
  can see it. The page says so.
- **No MongoDB yet.** The spec anticipated MongoDB Atlas. The repository interface that
  a Mongo implementation would satisfy exists and is exercised by two implementations,
  but no ORM is installed, because an unused ~10MB dependency would earn nothing in this
  build. See `EngineerDiary.md`.
- **Content is capped** at 24,000 characters per analysis and 5MB per upload.

## Roadmap

- **V1.1** — accounts, cloud sync (the repository seam is already in place), search,
  email ingestion, notifications.
- **V2** — OCR and images, voice capture, AI memory across sources, shared workspaces.
- **V3** — PWA, offline-first, push notifications.

A future mobile client (React Native) is a separate product, not a port of this one.

---

## Documentation

| Document | What it covers |
|---|---|
| [EngineerDiary.md](EngineerDiary.md) | Decisions, trade-offs, bugs, things that went wrong |
| [FeatureIntegrations&implementations.md](FeatureIntegrations&implementations.md) | Each feature: purpose, implementation, files, limits |
| [Non-technical-breakdown.md](Non-technical-breakdown.md) | Morrow in plain English |
| [ReviewerNotes.md](ReviewerNotes.md) | Capstone rubric mapping |
| [DeploymentChecklist.md](DeploymentChecklist.md) | Pre-deployment checklist and rollback |
| [Reflection.md](Reflection.md) | What was learned |
| [docs/](docs/) | Architecture, AI, security, testing, accessibility, product, roadmap |

---

Built as a Frontend AI Engineering Week 8 capstone.
