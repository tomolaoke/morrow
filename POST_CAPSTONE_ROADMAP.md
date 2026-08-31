# Post-Capstone Product Evolution

Everything in this document is **explicitly out of scope for the Week 8 capstone**, even
where marked "already built" below. It is included so a reviewer can see the full shape of
what the codebase now contains without mistaking any of it for a capstone requirement.
Full detail, including tiers beyond what's listed here: [docs/roadmap.md](docs/roadmap.md).

## Already built, ahead of the capstone brief

These exist in the tagged release but were never required by Week 8. Built and verified
live in earlier sessions, not part of the audits recorded in [TESTING.md](TESTING.md):

- **Supabase authentication** — email/password and Google OAuth sign-in scaffolding
  (`app/sign-in`, `app/sign-up`, `components/auth/`), a real live Supabase project.
- **Row Level Security** — Postgres RLS policies, adversarially tested with two real
  accounts to confirm one account cannot read or write another's rows, then cleaned up.
- **Cloud account schema** — the database schema and repository seam for multi-device
  workspace sync, not yet wired to the local-first `WorkspaceRepository` used by the
  actual app.

None of this is exercised by the capstone's own critical-journey or accessibility tests,
and Google OAuth has not been completed end-to-end (no OAuth client is configured).

## Not yet built — planned

**Cloud sync.** Wiring an `HttpRepository`/Supabase-backed implementation of
`WorkspaceRepository` so a signed-in user's workspace persists across devices. The seam
exists (see [ARCHITECTURE.md](ARCHITECTURE.md)); the implementation does not ship.

**Email ingestion.** Automatic capture of bills/contracts arriving by email, removing the
manual paste/upload step. Considered the highest-leverage post-capstone feature.

**Calendar integration, notifications, search at scale.**

**OCR / image capture, voice capture, DOCX support.** Same extraction pipeline, new
acquisition step — `/api/extract` is already separated for this reason.

**Community backend.** The current Community surface is local-only (browse/use/publish
against the local workspace). A real shared backend, moderation, and discovery are
unbuilt.

**Billing / tiers.** Documented as a plausible shape in [docs/roadmap.md](docs/roadmap.md);
no pricing has been validated with any user and nothing is implemented.

**PWA / offline reconciliation / push notifications.**

**Native mobile.** A separate React Native + WatermelonDB product, not a port, sharing
only the dependency-free domain layer. Not started.

## What this means for the capstone tag

`morrow-v1.0.0-capstone` includes the auth/RLS scaffolding above because it is genuinely
present in the codebase at the freeze point — removing it from the tag would misrepresent
what `HEAD` actually contains. It is documented here, separately, so it is never confused
with what Week 8 required or with what was verified as part of this capstone's own test
suite.
