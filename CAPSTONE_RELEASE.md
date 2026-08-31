# Morrow — Week 8 Capstone Release

**Tag:** `morrow-v1.0.0-capstone` (to be moved to the final commit before submission —
see [CAPSTONE_SUBMISSION.md](CAPSTONE_SUBMISSION.md))
**Frozen:** 2026-08-31 · **Updated:** 2026-08-31 (same day — a visual redesign and an
optional OCR capability were added and verified after the initial freeze; see below)

This document draws the line between what Week 8 required and what Morrow has become.
It exists because the codebase now contains real work that goes past the capstone brief
(Supabase auth, RLS, cloud scaffolding) — see [POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md)
for that half. This file describes only the capstone-relevant surface.

## What Morrow is (capstone scope)

A local-first assistant that turns unstructured text and photographed documents (bills,
emails, receipts, pasted text) into concrete commitments — what's due, what it's worth,
why it matters — grounded in a quote from the original source, not a guess. Ingest →
analyze → commitment → action, entirely in the browser, with an AI chat surface (Ask
Morrow) that answers questions about the user's own workspace with real streaming
responses.

## Verified this session

Every number below comes from a command actually run against this repository on
2026-08-31, against the current build (not a stale one — see the note on the dark-mode
bugs below for why that distinction mattered this time).

| Check | Result |
|---|---|
| `npm run typecheck` | Clean |
| `npm run lint` | Clean |
| `npm test` (Vitest) | **223/223 passing** |
| `npx playwright test` (E2E, desktop + mobile) | **40/40 passing** |
| Full-page accessibility audit (`@axe-core/playwright`, 9 routes × desktop/mobile) | **18/18 passing**, zero WCAG 2.1 A/AA violations |
| Lighthouse — Landing | Desktop 99/100/100/100, Mobile 72/100/100/100 (Performance/Accessibility/Best&nbsp;Practices/SEO) |
| Lighthouse — Sign-in | Desktop 99/100/100/100, Mobile 82/100/100/100 |
| Lighthouse — Today | Desktop 98/100/100/100, Mobile 68/100/100/100 |

Full methodology and route list: [TESTING.md](TESTING.md).

## Real bugs found and fixed this session

All four were caught by actually running the audits — none were visible from reading the
code, and none were guessed:

1. **A whole audit pass had been silently testing the wrong theme.** The previous
   accessibility runs resolved Morrow's "system" theme preference through the audit
   browser's own OS preference, which defaults to light in headless Chrome — so every
   prior "18/18, zero violations" claim was true, but had never actually exercised dark
   mode. Pinning the landing and auth pages to an explicit dark theme (for the visual
   redesign, below) made the audit hit real dark-mode CSS for the first time, and it
   found three real contrast bugs that had been latent all along:
   - **Sign-in / sign-up links relying on color alone**: `text-accent-soft` on
     `text-ink-muted` measured 1.34:1 (needs 3:1). Fixed by making the underline
     permanent instead of hover-only, and giving the "Continue locally" link its own
     color instead of inheriting its parent's.
   - **Landing page footer/detail text**: `text-white/40` and `text-white/45` measured
     3.81:1 against the dark canvas (needs 4.5:1 for body text). Bumped to `/55`–`/60`.
   - **Landing page card caption**: `text-bento-ink/50` on a white card measured 3.54:1.
     Bumped to `/70`.
2. **Missing `<main>` landmark on the landing page** (Lighthouse's `landmark-one-main`) —
   the whole page was one `<div>` tree with no landmark at all. Fixed in
   [app/page.tsx](app/page.tsx). (The equivalent bug on the auth pages was already fixed
   in an earlier pass — see [components/auth/auth-shell.tsx](components/auth/auth-shell.tsx).)

Two more real bugs from the previous verification pass, still holding:

3. **Heading order** — `EmptyState` hardcoded an `<h3>` under an `<h1>` with no `<h2>`
   between them. Fixed in [components/ui/states.tsx](components/ui/states.tsx).
4. **Link relying on color alone** on `/ask`'s empty state, 1.22:1 contrast, no
   underline. Fixed in [app/(app)/ask/page.tsx](app/(app)/ask/page.tsx).

## What's new since the initial freeze

- **A new AI-adjacent capability: OCR for photographed documents.** `/api/extract` now
  routes image uploads through [OCR.space](https://ocr.space/ocrapi)'s free-tier API
  when `OCR_SPACE_API_KEY` is configured — a real gap this closes, since receipts and
  bills are very often photographed rather than emailed as PDFs. Without the key,
  images behave exactly as before (captured, explained honestly as unreadable yet). A
  genuine trust trade-off this introduces — OCR misreads pass evidence grounding just as
  cleanly as correct reads, since grounding only proves the model didn't invent a quote,
  not that OCR read it correctly — is made visible with a "Read from a photo — check
  figures" badge on every source and commitment it produces. Full writeup:
  [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) and the README's "OCR for photographed
  documents" section. New tests: `tests/ocr/client.test.ts` (8 tests, all passing).
- **A full visual redesign of the landing and auth pages** to a bento-grid composition
  (dark canvas, pastel accent cards, oversized type) — reinterpreted from a design
  reference for Morrow's own content, not cloned. The workspace itself (Today, Inbox,
  Actions, Ask Morrow, Sources, Community, Settings) already went through a separate
  warm-palette redesign in an earlier pass within the same freeze window; see
  `EngineerDiary.md` for both.
- **The wordmark now reads "Morrow | Flyrank AI"** everywhere it appears (landing, both
  auth pages, and all three places the app shell renders it), changed in one place —
  `components/ui/logo.tsx` — so it can't drift out of sync between surfaces.

## What is explicitly NOT part of this claim

- Google OAuth was **not** exercised end-to-end (no real Google Cloud OAuth client is
  configured). The button renders and the request correctly reaches Supabase, which
  returns "provider not enabled" — that specific response was verified live; a completed
  sign-in was not.
- OCR was verified against the real OCR.space API using their published public test key
  for a one-time integration check (success and failure paths both observed live), not
  against a production key — the user has not yet registered one. The feature ships
  correctly disabled until they do.
- Vercel deployment was **prepared, not executed** — see [DeploymentChecklist.md](DeploymentChecklist.md).
  The user deploys manually.
- Everything under "Post-Capstone Product Evolution" in [POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md)
  (multi-user cloud sync, Community backend, billing, PWA, mobile) is out of scope for
  this release, even though some scaffolding for it already exists in this tag.

## Where to go next

- [CAPSTONE_SUBMISSION.md](CAPSTONE_SUBMISSION.md) — the submission-facing checklist.
- [ARCHITECTURE.md](ARCHITECTURE.md) / [docs/architecture.md](docs/architecture.md) — system design.
- [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) / [docs/ai-architecture.md](docs/ai-architecture.md) — how extraction and Ask Morrow work.
- [TESTING.md](TESTING.md) — full test/audit methodology and results.
- [ReviewerNotes.md](ReviewerNotes.md) — a plain assessment of strengths and known gaps.
