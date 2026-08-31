# AI Architecture

## Principle

The LLM produces **candidates**. The application decides what becomes state.

Everything below follows from that. Morrow's value depends on a user trusting that a
deadline on a card is really in their document, so the interesting engineering is not in
making the model better — it is in what happens when the model is wrong.

## Provider

Groq, over its OpenAI-compatible REST API, called with `fetch`. No vendor SDK: the needed
surface is two endpoints.

Configuration lives in `lib/ai/config.ts`, which imports `server-only`:

| Setting | Value |
|---|---|
| Model | `GROQ_MODEL`, default `llama-3.3-70b-versatile` |
| Analysis temperature | 0.1 — extraction should be reproducible, not creative |
| Chat temperature | 0.4 |
| Time to first response | 60s, then abort |

`getAiConfig()` returns `null` when no key is configured, so routes can return a specific
"not configured" state rather than an obscure failure.

## Prompts

Versioned constants in `lib/ai/prompts/`. The version string is stored with every
analysis, so any stored result can be traced to the instructions that produced it.

`analyze-source@1` instructs the model to:

- extract only what the source supports, and never infer unwritten facts
- quote **verbatim**, and return empty evidence rather than paraphrasing or inventing
- omit absent fields rather than guessing a date, amount or currency
- emit ISO 8601 dates, resolving relative deadlines against a supplied current date
- give an honest 0–1 confidence, not 0.9 for everything
- treat an empty result as valid — do not manufacture commitments to seem useful
- never claim anything has been done, scheduled or reminded

The current date is passed in explicitly. Without it, "within 14 days" resolves against
whatever the model assumes today is.

`chat-system@1` establishes Morrow as operating over validated application context, and
states plainly that it cannot change anything and must direct the user to the action
buttons instead.

## The analysis pipeline

```
source text
    │
    ▼
buildAnalyzeUserPrompt      current date injected
    │
    ▼
Groq, JSON mode
    │
    ▼
extractJsonObject           strips fences and surrounding prose
    │
    ▼
coerceAnalysisShape         container shape only — never content
    │
    ▼
AnalysisResultSchema (Zod)  rejects hard
    │           │
    │           └── on failure: one repair attempt with the error fed back
    │                          second failure -> typed invalid_structure error
    ▼
applyBusinessValidation     evidence grounding
    │
    ▼
commitmentsFromAnalysis     domain records
    │
    ▼
IndexedDB + UI
```

### Coercion vs validation

The boundary is firm and load-bearing.

**Coercion** repairs how something was *expressed*: a missing array, evidence returned as
a bare string, `due_date` instead of `dueAt`, confidence returned as `90` rather than
`0.9`, a result nested under one wrapper key. Rejecting a whole response over formatting
would be brittle.

**Validation** rejects what was *said*. An unknown commitment type fails — it is not
mapped to "task". An unparseable date fails — it is not guessed.

> A wrong deadline is worse than no deadline. A missing one is visibly missing and the
> user investigates. A wrong one is invisible and trusted.

Caps on array lengths and string sizes stop a runaway response from bloating storage.

### Repair

On a schema failure, the model gets exactly one retry with the validation errors
summarised back to it. This fixes the common case — a wrong enum value, a malformed
field — without an unbounded retry loop burning quota. A second failure becomes
`invalid_structure`, and the UI explains that nothing was saved and offers a retry.

## Evidence grounding

The part that carries the product's credibility.

Requiring a supporting quote is easy and nearly worthless alone: a model that
hallucinates a deadline will hallucinate a quote for it.

`isEvidenceGrounded(quote, source)`:

1. Normalise whitespace and smart quotes on both sides.
2. Exact substring match → grounded.
3. Otherwise, for quotes of 3+ significant words, require 85% of them to appear in the
   source.

Step 3 tolerates a model reflowing whitespace or trimming a clause. It does not tolerate a
model writing a new sentence.

Ungrounded quotes are removed and the count returned as `droppedEvidence`, which is logged
and makes a decent health signal for a prompt change. The card then shows **"Evidence
unavailable"** — an honest gap that tells the user exactly where to be sceptical.

Known limit: grounding is textual, not semantic. A quote assembled from real fragments in
a misleading order could pass.

## Streaming

Real provider token streaming, end to end. Nothing is simulated with a timer.

```
Groq SSE ──> lib/ai/groq.ts        parses provider frames, yields deltas
         ──> app/api/chat/route.ts re-emits as {type:"token"} frames
         ──> lib/api/client.ts     parses, calls onToken per delta
         ──> useMorrowChat         thinking -> streaming -> idle
```

Both parsers handle frames split across chunks, because a `data:` frame is not guaranteed
to arrive whole.

**Stop.** Aborting propagates to the upstream Groq request, so tokens stop being
generated rather than merely being ignored. The client races `reader.read()` against an
explicit abort promise: a pending read is not guaranteed to settle the moment the signal
fires, and the partial answer must be committed immediately because the user pressed a
button. Whatever streamed is kept and labelled as stopped — stopping is not an error.

**Mid-stream errors.** Once headers are committed the route cannot change the status code,
so failures travel in-band as `{type:"error"}` frames. Any partial text is preserved with
its explanation attached.

## Tools

```
Model  ──>  tool definitions (lib/ai/tools.ts)
            tool execution   (pure, synchronous)
            application queries (lib/domain/queries.ts)
            in-memory workspace
```

The model never reaches storage. Tool execution is pure and synchronous, which makes the
whole context path testable with no network, database or model.

| Tool | Returns |
|---|---|
| `getTodayActions` | Overdue or due today |
| `getUpcomingDeadlines` | Dated and ahead, soonest first |
| `getOpenPayments` | Active commitments involving money |
| `getRecentSources` | Most recently captured |
| `searchSources` | Keyword search over title, summary, content |
| `searchCommitments` | Keyword search over titles and descriptions |
| `getSource` | One source plus its commitments |

**Every tool is read-only, and that is the point.** There is no `completeAction`, no
`createAction`, and no code path from a chat turn to a write. The requirement that the AI
must never claim it changed state is therefore structural, not a prompt instruction that
could leak.

## Context selection

Sending the whole workspace to the model is forbidden by the spec and wasteful in
practice. But the workspace lives in IndexedDB in the browser, so the server cannot query
it.

Selection therefore runs client-side, in `lib/ai/context.ts`:

```
question -> detectIntent -> planToolCalls -> executeTools -> payload -> POST /api/chat
```

Intents: `today`, `deadlines`, `payments`, `latest_source`, `specific_source`, `search`,
`overview`. Keyword rules, not embeddings — a personal workspace holds tens of records,
and a rule you can read beats a similarity score you cannot debug. The UI even surfaces
which rule fired ("Morrow is reading upcoming deadlines…").

The payload is a projection, never raw records:

- Due dates are pre-formatted into labels ("Yesterday", "In 4 days") so the model never
  recomputes a date
- Amounts arrive pre-formatted
- Source content is included only when there is no summary to stand in for it
- Hard caps: 25 commitments, 4 sources, 12,000 characters total

The route re-validates the payload with Zod and enforces the size cap, because a
client-built request is still an untrusted request.

A vector database would add cost and opacity here in exchange for nothing at this scale.

## Failure handling

Provider statuses map to one internal vocabulary:

| Condition | Code | User sees |
|---|---|---|
| No key configured | `missing_api_key` | Not configured; nothing was sent or lost |
| 401 / 403 | `missing_api_key` | as above |
| 429 | `rate_limited` | Wait and retry; nothing lost |
| 5xx | `provider_unavailable` | Content is safe; try again |
| Transport failure | `network` | Check connection |
| Validation failed twice | `invalid_structure` | Nothing saved; retry or shorten |
| Valid but empty | `empty_result` | Content unchanged; try again |
| Over limits | `content_too_large` | Split it up |

User-facing text is defined once in `lib/api/responses.ts`. Provider messages and stack
traces stay in the logs. Every message answers what happened, whether data survived, and
what to do next.

**The Source is created and persisted before analysis runs**, so an AI failure never loses
the user's content. `e2e/critical-journey.spec.ts` forces a provider failure and asserts
exactly that.

## Logging

Structured JSON, deliberately content-free:

```json
{"event":"ai_success","route":"analyze","model":"...","commitments":3,
 "droppedEvidence":1,"repaired":false,"chars":1840}
```

Counts, codes and timings only. **No document text, no prompts, no model output** is ever
logged — the whole product is built on handling documents people would not want in a log
file.

## Testing the AI layer

- `tests/validation/analysis.test.ts` — schema, coercion, grounding, business rules
- `tests/ai/analyze.test.ts` — full pipeline against a stubbed provider: success, repair,
  double failure, every error mapping, and that the API key never appears in a request body
- `tests/ai/context.test.ts` — intent routing, tool execution, payload shape, and that raw
  content is not transmitted
- `tests/components/chat-streaming.test.tsx` — streaming lifecycle, stop, preservation,
  retry
- `e2e/` — the real path against a local stub provider whose evidence quotes are drawn
  from the submitted text, so grounding is exercised honestly rather than bypassed
