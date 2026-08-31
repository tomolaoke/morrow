# Architecture (Capstone Overview)

This is the reviewer-facing summary. Full depth lives in [docs/architecture.md](docs/architecture.md).

## Shape

Morrow is local-first: the browser holds all user data, and the server is stateless.

```
Browser                                    Server (stateless)
─────────────────────────────────────      ─────────────────────────────
React components                           POST /api/extract   file  -> text  (unpdf / mammoth / xlsx / OCR.space)
      │  read/write                        POST /api/analyze   text  -> AnalysisResult
      ▼                                    POST /api/chat      turns -> SSE stream
WorkspaceProvider  (in-memory state)             │
      │  write-through                           ▼
      ▼                                    Groq (OpenAI-compatible REST)
WorkspaceRepository  (interface)
      ├── IndexedDbRepository   default
      └── MemoryRepository      tests, private-browsing fallback
```

Route handlers are pure transformations: text in, structured data or tokens out. No
server-side session or database is required for the capstone-scope product to function.

## Layers

| Layer | Location | Responsibility |
|---|---|---|
| Routes | `app/` | Rendering, HTTP |
| Components | `components/` | Presentation, interaction |
| Workspace state | `components/workspace/` | In-memory state, write-through persistence |
| Domain | `lib/domain/` | Business rules (depends on nothing) |
| Validation | `lib/validation/` | Schemas, business validation |
| AI | `lib/ai/` | Prompts, provider, tools, context — see [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) |
| OCR | `lib/ocr/` | Optional image-to-text via OCR.space, gated on `OCR_SPACE_API_KEY` |
| Storage | `lib/storage/` | Persistence contract + implementations |
| API client | `lib/api/` | Typed fetch, errors, rate limiting |

`WorkspaceRepository` is the deliberate seam: it is the one interface a future cloud
persistence layer would implement, without touching any component. That work is
post-capstone (see [POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md)) — the interface
already exists, the cloud implementation does not ship in this release beyond the
Supabase auth/RLS scaffolding noted there.

## Frontend

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4. Design tokens are CSS
custom properties under `@theme`; light/dark is a `[data-theme]` attribute swap, not a
class-based override, so both themes share one set of component styles.

## Testing architecture

Vitest + React Testing Library for unit/component tests (223 tests), Playwright for E2E
against a real production build (40 tests across desktop and mobile), plus a dedicated
full-page accessibility audit suite using `@axe-core/playwright`. Detail in
[TESTING.md](TESTING.md).
