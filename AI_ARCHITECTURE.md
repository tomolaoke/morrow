# AI Architecture (Capstone Overview)

Reviewer-facing summary. Full depth lives in [docs/ai-architecture.md](docs/ai-architecture.md).

## Principle

The LLM produces **candidates**. The application decides what becomes state. Morrow's
value depends on a user trusting that a deadline on a card is really in their document —
so the design effort goes into what happens when the model is wrong, not just into getting
answers.

## Provider

Groq, called over its OpenAI-compatible REST API with plain `fetch` (no vendor SDK).
`getAiConfig()` (`lib/ai/config.ts`) returns `null` when no API key is configured, so
routes surface an explicit "not configured" state instead of an opaque failure.

## Two real, distinct capabilities

1. **Structured extraction** (`POST /api/analyze`) — turns raw source text into an
   `AnalysisResult`: commitments with a title, optional due date, optional amount, a
   confidence score, and a **verbatim quoted excerpt** as evidence. The prompt
   (`analyze-source@1`) explicitly instructs the model to omit fields it cannot support
   rather than guess, and to return an empty result rather than manufacture a commitment.
   Confidence is expected to vary, not default to 0.9 for everything.
2. **Grounded streaming chat** (`POST /api/chat`, "Ask Morrow") — Server-Sent Events,
   token-by-token, that can be stopped mid-stream by the user with the partial answer
   preserved. The system prompt (`chat-system@1`) states plainly that Morrow cannot change
   anything and must point the user at the actual action buttons instead of claiming to
   have acted. This was verified with a real E2E test asserting Morrow's response never
   claims to have made a change.

## Verified this session

- Streaming behavior (token-by-token delivery, stop/resume, survives navigation away and
  back, grounded suggested prompts) — covered by `e2e/streaming.spec.ts`, part of the
  40/40 E2E pass recorded in [TESTING.md](TESTING.md).
- Evidence grounding — the critical-journey E2E test extracts a real commitment from a
  sample bill and asserts the card's evidence blockquote actually contains the amount
  quoted from the source text, not just a plausible-looking claim.
- Failure handling — a forced-failure test confirms that when the provider errors, the
  source is preserved (not lost) and the UI offers a retry, rather than silently dropping
  the user's input.

## A third capability: OCR as an input path, not a model

**OCR is not an AI capability by itself** — it's classical text recognition, not an LLM —
but it's documented here because it feeds directly into capability #1 above and changes
what evidence grounding can actually promise.

`lib/ocr/client.ts` sends photographed/scanned images to
[OCR.space](https://ocr.space/ocrapi)'s free-tier API when `OCR_SPACE_API_KEY` is
configured; `lib/ocr/config.ts` mirrors `getAiConfig()`'s "return null when unconfigured"
pattern exactly. The extracted text is then handed to the same `analyzeSource` pipeline
as any other source — no special-casing in the AI layer at all.

**Why this matters for the trust story.** Evidence grounding (`isEvidenceGrounded` in
`lib/validation/analysis.ts`) checks that every AI-quoted sentence appears verbatim in the
source text. For a directly-parsed PDF or pasted text, that's a strong guarantee: the
source text *is* the document. For an OCR'd image, it's a weaker one — the "source text"
is already OCR's interpretation of the image, and a misread digit (`38,400` → `3B,4OO`)
would pass grounding just as cleanly as a correct read, because grounding only proves the
model didn't invent the quote, not that OCR read the image correctly.

Rather than let that gap sit silently, every source with `extractionMethod: "ocr"` — and
every commitment derived from it — carries a visible "Read from a photo — check figures"
badge (`components/sources/ocr-badge.tsx`). This is the same instinct that produced
evidence grounding in the first place: don't let a plausible-looking output carry more
confidence than the pipeline that produced it actually earned.

## What is out of scope for this claim

- No fine-tuning, no custom model, no RAG/vector store — Groq's hosted model plus prompt
  engineering and post-hoc validation is the entire LLM surface.
- No agentic tool-calling beyond the read-only tools Ask Morrow uses to query the user's
  own workspace context.
- OCR covers standalone images only — a scanned/image-only PDF still produces no text,
  since it goes through the direct PDF parser rather than falling back to OCR.
