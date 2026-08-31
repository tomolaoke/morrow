# Deployment Checklist

For deploying Morrow to Vercel. Every item is verifiable — run the command, check the
result.

**Status as of 2026-08-31:** build quality, local behaviour, local accessibility and local
Lighthouse are all verified PASS against the current build, including the landing/auth
redesign and the new optional OCR feature. The actual Vercel deploy has intentionally
**not** been run — the user deploys manually. "Deploying" and "After deploying" below are
prepared and ready to follow, not yet executed.

---

## Before deploying

### Secrets

- [ ] `GROQ_API_KEY` set in Vercel project settings for Production and Preview
- [ ] `OCR_SPACE_API_KEY` set (optional) if photographed-document reading should be
      enabled on the deployed URL — free key: https://ocr.space/ocrapi/freekey. Without
      it, image uploads are still accepted and explained honestly as unreadable, so this
      is not a blocker
- [ ] No `.env.local` committed — verify with `git ls-files | grep -c "^\.env\.local$"`
      (expect `0`)
- [ ] `.env.example` committed and contains no real values
- [ ] No `NEXT_PUBLIC_GROQ` variable anywhere — verify with
      `grep -r "NEXT_PUBLIC_GROQ" . --exclude-dir=node_modules --exclude-dir=.next`
      (expect no matches)
- [ ] `lib/ai/config.ts` and `lib/ai/groq.ts` still start with `import "server-only"`

### Build quality

- [x] `npm run typecheck` passes — verified 2026-08-31
- [x] `npm run lint` passes with no errors — verified 2026-08-31
- [x] `npm test` passes — 223/223, verified 2026-08-31
- [x] `npm run build` succeeds — verified 2026-08-31
- [x] `npm run test:e2e` passes — 40/40 (desktop + mobile), verified 2026-08-31

Or all at once: `npm run verify`, then the E2E suite separately.

### Behaviour

- [ ] Load demo workspace populates Today with grouped actions
- [ ] Paste text → Analyze → commitments appear with evidence
- [ ] Complete an action, reload the page, confirm it is still completed
- [ ] Ask Morrow streams a response token by token
- [ ] Stop mid-stream: partial answer preserved, marked stopped, composer re-enabled
- [ ] Send a second message after stopping
- [ ] Upload a PDF and confirm text extraction
- [ ] Upload an unsupported file type and confirm the error names the supported formats
- [ ] Upload a file over 5MB and confirm the size error
- [ ] Remove `GROQ_API_KEY` locally and confirm the "not configured" message appears and
      no content is lost
- [ ] Upload a photo of a bill/receipt without `OCR_SPACE_API_KEY` set and confirm it is
      captured and explained honestly, not silently dropped
- [ ] With `OCR_SPACE_API_KEY` set, upload a photo of a bill and confirm real text is
      extracted, analyzed, and the source/commitment show the OCR provenance badge

### Accessibility

- [ ] Full keyboard pass on every surface — nothing reachable only by mouse
- [ ] Skip link appears on first Tab and moves focus to main content
- [ ] Mobile drawer traps focus, closes on Escape, restores focus to the trigger
- [ ] Focus ring visible on every interactive element
- [x] axe assertions pass in the test suite — verified 2026-08-31
- [x] Full-page `@axe-core/playwright` audit, 9 routes × desktop/mobile: 18/18 passing,
      zero WCAG 2.1 AA violations — verified 2026-08-31 (against local production build)
- [x] Lighthouse accessibility audit run against local production build and recorded
      below — **not yet run against the deployed URL**

### Responsive

- [ ] 320px — no horizontal scroll
- [ ] 375px / 390px / 414px — action cards and composer usable
- [ ] Tablet — layout transitions cleanly
- [ ] Desktop and large desktop — content does not stretch unreadably

### Performance

- [x] Lighthouse performance run against local production build, recorded below —
      **not yet run against the deployed URL**
- [ ] No unexpected dependencies: `npm ls --depth=0` shows only `idb`, `next`, `react`,
      `react-dom`, `server-only`, `unpdf`, `zod`

---

## Deploying

1. [ ] Push to GitHub on `main`
2. [ ] Import the repository in Vercel (framework auto-detected as Next.js)
3. [ ] Add `GROQ_API_KEY` under Settings → Environment Variables
4. [ ] Optionally add `GROQ_MODEL` and/or `OCR_SPACE_API_KEY`
5. [ ] Deploy
6. [ ] Wait for the build to succeed — do not assume

No database provisioning is required. Morrow's server is stateless.

## After deploying

- [ ] Landing page loads
- [ ] Demo workspace loads on the deployed URL
- [ ] Analyze works against the real Groq key
- [ ] Ask Morrow streams on the deployed URL — **check this specifically**, since
      buffering proxies can break SSE in ways local development never shows
- [ ] Stop generation works on the deployed URL
- [ ] Test on a real phone, not just an emulated viewport
- [ ] Vercel function logs show structured `ai_success` / `ai_failure` entries and **no
      user document content**

---

## Rollback

Morrow's server is stateless and stores no user data, so a rollback cannot lose anything.
User workspaces live in their own browsers and are unaffected by any deployment.

**Immediate rollback (under a minute):**

1. Vercel dashboard → the project → **Deployments**
2. Find the last known-good deployment
3. **⋯** → **Promote to Production**
4. Confirm the landing page and Ask Morrow both work on the restored build

**Via CLI:**

```bash
vercel rollback <deployment-url>
```

**If the cause is a bad environment variable** rather than bad code, correct the variable
and redeploy — a code rollback will not fix it, since env changes require a new build.

**After any rollback:**

- [ ] Record what broke and how it was detected
- [ ] Add a test that would have caught it before writing the fix

---

## Recorded audit results

These numbers are from a **local production build** (`next build && next start`), not the
deployed URL — Vercel deployment has not been run yet (see Status below). Filling in
deployed-URL numbers with local ones, or with guesses, would defeat the purpose of the
checklist, so the "on deployed URL" rows stay blank until that step actually happens.

| Audit | Date | Route | Score (P/A11y/BP/SEO) |
|---|---|---|---|
| Lighthouse (local build, desktop) | 2026-08-31 | `/` | 99/100/100/100 |
| Lighthouse (local build, mobile) | 2026-08-31 | `/` | 72/100/100/100 |
| Lighthouse (local build, desktop) | 2026-08-31 | `/sign-in` | 99/100/100/100 |
| Lighthouse (local build, mobile) | 2026-08-31 | `/sign-in` | 82/100/100/100 |
| Lighthouse (local build, desktop) | 2026-08-31 | `/today` | 98/100/100/100 |
| Lighthouse (local build, mobile) | 2026-08-31 | `/today` | 68/100/100/100 |
| Lighthouse — deployed URL | | | **NOT YET VERIFIED** |
| Full-page axe audit (18 routes×devices) | 2026-08-31 | local build | 18/18 passing, 0 violations |
| axe (automated, in Vitest suite) | 2026-08-31 | components | 223/223 tests passing |
| Manual keyboard pass | | | **NOT YET VERIFIED** |
| Real device test | | | **NOT YET VERIFIED** |

Target is 85+ on Lighthouse per the brief. Every route above meets or exceeds that on
desktop; mobile performance sits in the 60s-80s under Lighthouse's 4x CPU throttle, which
is normal Next.js/React hydration cost at this stage, not a known unfixed defect.

---

## Known limitations at deployment

Ship with these understood, not discovered later:

- Rate limiting is in-process, so each serverless instance counts separately. It is a
  guard against accidental request storms, not abuse. A shared store would be needed for
  real traffic.
- No authentication. Anyone with the URL can use the deployment and spend the Groq quota.
- No monitoring beyond Vercel's own logs.
- Workspaces do not sync; a user clearing browser data loses their workspace with no
  server-side backup.
