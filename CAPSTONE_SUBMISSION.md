# Capstone Submission Checklist

Repository: https://github.com/tomolaoke/morrow
Release tag: `morrow-v1.0.0-capstone`

## Functionality

- [x] Ingest unstructured text/files into a workspace
- [x] AI extraction into structured commitments, grounded in a quoted source
- [x] Commitment lifecycle (complete, reopen, snooze, dismiss), persisted
- [x] Ask Morrow — real streaming chat over the user's own workspace data, with
      stop/resume, and answers that do not claim to have changed anything
- [x] Local-first persistence (IndexedDB), with a demo workspace for immediate exploration
- [x] Light/dark theme, currency preference
- [x] Responsive layout (top-nav shell on desktop, drawer navigation below)
- [x] Optional OCR for photographed bills/receipts (`OCR_SPACE_API_KEY`), with a visible
      provenance badge disclosing the extra trust gap it introduces

## Quality gates (all run 2026-08-31, see [TESTING.md](TESTING.md) for full detail)

- [x] TypeScript typecheck clean
- [x] ESLint clean
- [x] 223/223 unit and component tests passing
- [x] 40/40 E2E tests passing (desktop + mobile)
- [x] 18/18 full-page accessibility audits passing, zero WCAG 2.1 AA violations —
      including, on a later pass, the first real test of dark mode across this codebase
      (see [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md) for why earlier passes had missed it)
- [x] Lighthouse run against a real production build (not `next dev`) for landing,
      sign-in, and Today, desktop and mobile

## Documentation

- [x] [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md) — scope and verified results
- [x] [ARCHITECTURE.md](ARCHITECTURE.md) — system design
- [x] [AI_ARCHITECTURE.md](AI_ARCHITECTURE.md) — AI pipeline
- [x] [TESTING.md](TESTING.md) — test/audit methodology and results
- [x] [POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md) — explicitly out-of-scope work
- [x] [ReviewerNotes.md](ReviewerNotes.md) — honest strengths/gaps assessment
- [x] [DeploymentChecklist.md](DeploymentChecklist.md) — real PASS/FAIL/NOT-YET-VERIFIED status

## Deployment

- [x] Production build (`next build`) verified to succeed locally
- [x] Environment variable list confirmed (see [DeploymentChecklist.md](DeploymentChecklist.md))
- [ ] Actual Vercel deployment — **not performed by design**; the user deploys manually

## Explicitly not claimed

- Google OAuth was not completed end-to-end (no OAuth client configured yet)
- No production URL exists yet — this submission is source-and-tag only until manual deploy
