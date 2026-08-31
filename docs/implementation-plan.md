# Morrow — Implementation Plan

Status: living document. Written before implementation, updated as decisions change.

## 1. Scope

Morrow turns information into action. The MVP delivers one complete vertical loop:

```
Paste / upload  ->  Source  ->  AI analysis  ->  Commitments  ->  Actions  ->  Ask Morrow
```

Everything outside that loop is either lightweight or explicitly marked as not implemented.

## 2. Architecture

```
Browser (local-first workspace)
  React app  ->  WorkspaceProvider (in-memory state)
                   |  write-through
                   v
                 WorkspaceRepository interface
                   |
                   +-- IndexedDbRepository   (browser, default)
                   +-- MemoryRepository      (tests, SSR)
                   +-- [future] HttpRepository -> MongoDB

Server (Next.js route handlers)
  POST /api/extract  file -> plain text        (unpdf / utf-8 decode)
  POST /api/analyze  text -> AnalysisResult    (Groq + Zod validation)
  POST /api/chat     messages + context -> SSE stream (Groq)
```

The server is **stateless**. It never stores user content. All workspace state lives in the
browser's IndexedDB. This is what makes the MVP usable with zero paid services and no account.

### Why the server holds no state

The spec asks for MongoDB Atlas readiness. The MVP does not install Mongoose, because an unused
ORM is ~10MB of dependency for zero MVP behaviour and conflicts with the "minimal dependencies"
requirement. Instead the seam that Mongo would sit behind is real and exercised:
`lib/storage/repository.ts` defines `WorkspaceRepository`, and two implementations already satisfy
it. Adding a Mongo-backed implementation is a new file, not a UI rewrite. This is documented in
`docs/architecture.md` and `EngineerDiary.md`.

## 3. Domain model

```ts
Source {
  id, title, kind: 'text' | 'file', fileName?, mimeType?,
  content, charCount, createdAt,
  analysis: {
    status: 'not_analyzed' | 'analyzing' | 'analyzed' | 'failed',
    summary?, attentionItems?, questions?, model?, promptVersion?, analyzedAt?, error?
  }
}

Commitment {
  id, sourceId,
  title, description?,
  type: task | deadline | payment | follow_up | decision | appointment | renewal | review,
  priority: low | medium | high,
  dueAt?, amount?: { value, currency },
  confidence: 0..1,
  evidence: [{ text, sourceReference? }],
  status: open | completed | snoozed | dismissed,
  snoozedUntil?, createdAt, updatedAt, completedAt?
}
```

Business rules live in `lib/domain/`, never in components:

- `dates.ts` — `getTemporalBucket(commitment, now)` -> `overdue | today | tomorrow | this_week | upcoming | no_date`
- `commitments.ts` — status transitions (complete / reopen / snooze / dismiss), sorting
- `queries.ts` — deterministic workspace queries, also used as AI tool implementations

The LLM extracts dates. The **application** decides what is overdue.

## 4. AI architecture

- Provider: Groq, OpenAI-compatible REST endpoint, called with `fetch`. No SDK dependency.
- Config: `lib/ai/config.ts`. Model from `GROQ_MODEL`, defaulting to `llama-3.3-70b-versatile`.
- Prompts: `lib/ai/prompts/` — versioned constants, not inline strings.
- Analysis: JSON mode -> `AnalysisResultSchema` (Zod) -> business validation -> persist.
  One repair retry on invalid JSON, then a typed error surfaced to the UI.
- Chat: real token streaming over SSE. No simulated typing.

### Context selection

The workspace lives in the browser, so the server cannot query it. Selection therefore runs
client-side as a pure, unit-tested function (`lib/ai/context.ts`) that picks a small relevant
slice — never the whole workspace — and sends only that. The route re-validates the slice and
enforces a size cap.

### Tools

MVP tools are **read-only**: `getTodayActions`, `getUpcomingDeadlines`, `getOpenPayments`,
`searchSources`, `getSource`. They are implemented once in `lib/domain/queries.ts` and exposed to
the AI layer through `lib/ai/tools.ts`. There are no mutation tools, so the model is structurally
incapable of claiming it changed state. The system prompt states this explicitly.

## 5. Routes and surfaces

| Route | Status |
|---|---|
| `/` | Landing — concise, single CTA |
| `/today` | Home / Today — what needs attention |
| `/inbox` | Ingestion + analysis |
| `/actions` | Commitment workspace |
| `/ask` | Streaming Morrow AI |
| `/sources`, `/sources/[id]` | Source list + detail with evidence |
| `/community` | Local workflow templates (browse / use / publish) |
| `/settings` | Preferences, demo data, export, reset |

## 6. Persistence

IndexedDB via `idb`. Object stores: `sources`, `commitments`, `conversations`, `settings`,
`workflows`. Repository interface keeps the UI ignorant of the backing store.

## 7. Testing

- Vitest + React Testing Library — domain logic, Zod validation, repository, key components
- axe-core — accessibility assertions on rendered surfaces
- Playwright — the critical journey, and the streaming start/stop/preserve/resend flow
  (Groq is stubbed at the network layer so E2E is deterministic and free)

## 8. Build order

Shell -> Today -> Inbox -> analysis -> commitments -> Actions -> streaming chat -> context ->
sources/evidence -> responsive/a11y -> tests -> docs.
