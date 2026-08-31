# Architecture

## Shape

```
Browser                                    Server (stateless)
─────────────────────────────────────      ─────────────────────────────
React components                           POST /api/extract   file  -> text
      │  read/write                        POST /api/analyze   text  -> AnalysisResult
      ▼                                    POST /api/chat      turns -> SSE stream
WorkspaceProvider  (in-memory state)             │
      │  write-through                           ▼
      ▼                                    Groq (OpenAI-compatible REST)
WorkspaceRepository  (interface)
      ├── IndexedDbRepository   default
      └── MemoryRepository      tests, private-browsing fallback
```

The server holds no state. Every user record lives in the browser. Route handlers are
pure transformations: text in, structured data or tokens out.

## Layers

| Layer | Location | Responsibility | Depends on |
|---|---|---|---|
| Routes | `app/` | Rendering, HTTP | components, lib |
| Components | `components/` | Presentation, interaction | lib |
| Workspace state | `components/workspace/` | In-memory state, write-through | domain, storage, api |
| Domain | `lib/domain/` | Business rules | nothing |
| Validation | `lib/validation/` | Schemas, business validation | domain |
| AI | `lib/ai/` | Prompts, provider, tools, context | domain, validation |
| Storage | `lib/storage/` | Persistence contract + impls | domain |
| API client | `lib/api/` | Typed fetch, errors, rate limit | domain |

`lib/domain/` depends on nothing. That is deliberate: it makes every business rule
testable without a renderer, a network or a database.

## The domain layer

The rule the codebase enforces: **no component contains a business rule.**

```ts
// Not this, scattered across components:
if (new Date(commitment.dueAt) < new Date()) { ... }

// This, in one place, tested against a fixed clock:
getTemporalBucket(commitment, now)  // -> "overdue" | "today" | ...
```

| Module | Owns |
|---|---|
| `dates.ts` | Temporal buckets, day arithmetic, date formatting, snooze times |
| `commitments.ts` | Status transitions, urgency ordering, grouping, amount formatting |
| `queries.ts` | Workspace queries — also the AI tool implementations |
| `sources.ts` | Source construction, analysis → commitment conversion |
| `types.ts` | The domain vocabulary |
| `workflows.ts` | Bundled community templates |
| `demo.ts` | Demo workspace, built relative to the current date |

`queries.ts` being shared between the UI and the AI tool layer matters: the assistant and
the interface cannot disagree about what is due today, because they call the same
function.

## State management

One React context, no state library.

`WorkspaceProvider` holds sources, commitments, workflows, messages and preferences in
memory for instant rendering, and writes through to the repository on every mutation. The
UI never touches storage directly.

Two rules learned the hard way (see `EngineerDiary.md`):

1. **State updaters must be pure.** Reading a value assigned inside a `setState` updater
   does not work — the updater may not have run yet. Compute the next record from current
   state first, then update, then persist.
2. **Derive instead of storing.** The mobile drawer records the route it was opened on and
   derives `open && openedAt === pathname`, rather than closing itself in an effect.

Failed writes set `persistenceError`, which renders a banner saying the change is visible
but was not saved. Silent data loss is the worst possible failure for this product.

## Persistence

`WorkspaceRepository` is the only contract the UI knows:

```ts
interface WorkspaceRepository {
  load(): Promise<WorkspaceSnapshot>;
  saveSource(source: Source): Promise<void>;
  saveCommitments(commitments: Commitment[]): Promise<void>;
  deleteCommitmentsForSource(sourceId: string): Promise<void>;
  // ...
}
```

IndexedDB over localStorage: sources are tens of kilobytes, writes are async so they never
block rendering, and the 5MB localStorage ceiling is reachable in normal use. Object
stores: `sources`, `commitments` (indexed by `sourceId`), `workflows`, `messages`, `meta`.
Batch writes use a single transaction so a partial batch cannot be persisted.

Both implementations are held to one shared contract test suite
(`tests/storage/repository.test.ts`).

### Where MongoDB would go

The spec anticipated MongoDB Atlas + Mongoose. No ORM is installed — it would be ~10MB
serving no code path in a local-first build. What matters is the seam, and the seam is
real: a `MongoRepository` (or an `HttpRepository` calling routes that use Mongoose) is a
new file implementing the same interface. No component changes.

Reasoning in `EngineerDiary.md`; the deviation is stated in the README.

## Server boundary

Three route handlers, all `runtime = "nodejs"` and `dynamic = "force-dynamic"`.

| Route | Why it is server-side |
|---|---|
| `/api/extract` | PDF parsing is a Node concern; a parser has no place in the client bundle |
| `/api/analyze` | Holds the API key; performs validation that must not be client-trusted |
| `/api/chat` | Holds the API key; proxies the provider stream |

The API key is confined to modules importing `server-only`, so an accidental client
import fails at build time rather than shipping a secret.

## Rendering

The landing page is a server component with no client JavaScript. Workspace surfaces are
client components, because they read IndexedDB and manage interaction — server rendering
data that only exists in the browser would be pointless. 11 of 13 routes are statically
prerendered; the shell is static and the data hydrates.

## Dependencies

Runtime: `next`, `react`, `react-dom`, `zod`, `idb`, `unpdf`, `server-only`.

Deliberately absent, with what replaced them:

| Not used | Instead |
|---|---|
| A UI component library | ~400 lines of primitives in `components/ui/` |
| An icon package | Hand-drawn inline SVGs on a 24px grid |
| `date-fns` / `dayjs` | `lib/domain/dates.ts` + `Intl` |
| `clsx` / `tailwind-merge` | A 3-line `cn()` |
| An AI SDK | `fetch` against two endpoints |
| A state library | One React context |
| Mongoose | The repository interface |

Each was a small enough need that a dependency would have cost more in bundle size and
imposed design decisions than it saved in code.
