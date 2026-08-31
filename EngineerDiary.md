# Engineer Diary

Engineering decisions, trade-offs and mistakes on Morrow. Written for someone who wants
to know *why* the code is shaped this way, including the parts that went badly.

---

## Capstone Phase / Post-Capstone Evolution

Everything below this line up to the Week 8 freeze (`morrow-v1.0.0-capstone`, tagged
2026-08-31) documents work either required by, or genuinely completed within, the
capstone period — including the Supabase auth/RLS scaffolding, which exceeds the strict
Week 8 brief but was built in the same period and is disclosed as such in
[POST_CAPSTONE_ROADMAP.md](POST_CAPSTONE_ROADMAP.md). Entries added after the freeze date
belong to post-capstone product evolution and will be marked as such when they appear.

The final capstone session (2026-08-31) added: full-page accessibility auditing
(`@axe-core/playwright`, replacing reliance on component-only axe checks for the
accessibility claim), real Lighthouse runs against a production build, three real
accessibility bugs found and fixed by those audits (heading order, a missing landmark, a
color-only link), a landing-page product preview and features section, a Google-branded
sign-in button, and this documentation set. Full detail: [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md).

### Same-day continuation (2026-08-31): workspace redesign, a second visual pass, and OCR

Three more rounds of work landed after the initial freeze, in the same session:

**1. Workspace visual redesign.** The whole design-token system moved from an
indigo-on-near-black identity to a warm cream/near-black/burnt-orange one (both themes
repainted, larger card radii, new `panel`/`accent2` tokens for "Morrow is actively
reasoning" surfaces), the app shell's nav became pill-styled with count badges and an
"Ask Morrow" promo card, Today gained a dark hero panel and real stat tiles, and Actions
became a genuine kanban board — one column per temporal bucket instead of a stacked list.
One real accessibility bug came out of this pass: the initial accent color measured
2.96:1 against white button text (axe caught it, not a guess), darkened to hold ~4.7:1.
This shipped as commit `6f1b68a` but was never separately diarized until now.

**2. A landing/auth redesign to a bento-grid composition**, reinterpreting a design
reference (dark canvas, pastel accent cards, oversized light-weight type) with Morrow's
own content rather than cloning it — every card maps to something the product actually
does (real demo-workspace data, real supported-format list, a design-position spectrum
explicitly labelled as positions rather than measurements, since Morrow has no user
metrics to report honestly). The wordmark also picked up a client-mandated
`| Flyrank AI` attribution, changed in exactly one place (`components/ui/logo.tsx`) so
every surface stays in sync automatically.

**This pass is also where a real gap in the verification process itself got found**, and
it is worth writing up plainly because it is more instructive than any single CSS fix.
Pinning the landing/auth pages to an explicit dark theme — needed because pastel cards
need a near-black page to sit on — made the full-page accessibility audit exercise real
dark-mode CSS for the *first time*. Every previous "18/18 passing, zero violations" claim
in this repository's history had been true, but accidentally scoped: the audit browser
resolves Morrow's "system" theme preference through its own OS color-scheme setting,
which defaults to light in headless Chrome, so dark mode had simply never been under test.
The moment it was, three real contrast bugs surfaced immediately (two links relying on
color alone at 1.34:1, and low-opacity white/near-black text pairs at 3.5-3.8:1 against
their backgrounds) — bugs that had been sitting in shipped code the whole time. Separately,
a fourth bug (a missing `<main>` landmark on the redesigned landing page) was caught the
same way. All four are fixed; see [CAPSTONE_RELEASE.md](CAPSTONE_RELEASE.md) for specifics.

A second, smaller methodology bug compounded this: after fixing the landmark issue, a
Lighthouse re-run kept reporting the *pre-fix* score. The cause turned out to be a stale
`next start` process still bound to the verification port from an earlier run, silently
serving an old build while a second start attempt failed with `EADDRINUSE` and went
unnoticed. Caught by `curl`-ing the served HTML directly and seeing no `<main>` tag,
rather than trusting the tool's output. Recorded because "the audit passed" is a claim
about what was actually served, not just about what the source says.

**3. OCR for photographed documents**, closing a real gap: bills and receipts are often
photographed, not emailed as PDFs, and Morrow previously had no path for that at all
(`kind: "unextractable"`, same bucket as a `.zip` file). `/api/extract` now routes image
uploads through OCR.space's free-tier API when `OCR_SPACE_API_KEY` is configured, using
the exact "return `null` when unconfigured, let the route degrade gracefully" pattern
`lib/ai/config.ts` already established for Groq — so the feature ships fully working with
zero risk to anyone who hasn't registered a key, verified by checking the served behavior
both with and without one configured (including one live round-trip against OCR.space's
real API using their published public test key, exercising both a real provider error and
a real successful extraction).

The interesting part isn't the API call, though — it's that OCR quietly weakens the
guarantee evidence grounding makes. Grounding checks that an AI quote appears in the
source text; for OCR'd text, "the source text" is already OCR's interpretation of the
image, so a misread figure would pass grounding exactly as cleanly as a correct one. Built
a provenance badge (`extractionMethod: "ocr"` on the `Source`, surfaced everywhere that
source's data appears — the source card, the source detail page, and every commitment
derived from it) rather than treating this as an edge case to ignore. This is the same
principle evidence grounding was built on, applied one layer further out: don't let a
number look more certain than the pipeline that produced it actually is.

---

## Why Morrow exists

The starting observation is narrow and specific: the consequential part of a document is
usually one sentence, and it is usually not the first one. A bill's due date. A
contract's notice period. A renewal notice's cancellation window.

That gap has a shape most tools miss. A summarizer answers "what does this say", which is
not the question. A todo app answers "what did you decide to do", which requires you to
have already read and understood the thing. The unserved step is between them: *read this
and tell me what it obliges me to do.*

So the fundamental unit is not the document. It is the **commitment** — a thing a person
must do, pay, decide, attend, renew or review, which emerged from a document and which
retains a pointer back to the sentence that created it.

That last clause turned out to drive most of the architecture.

---

## Decision: the LLM is a candidate generator, not a source of truth

The single most important design constraint. A language model reading a bill will
sometimes produce a plausible, wrong due date. If the app renders model output directly,
the product's core promise becomes a liability: it tells you confidently when to pay, and
sometimes it is lying.

So model output passes through four stages before it can become state:

```
model JSON -> shape coercion -> Zod schema -> business validation -> application state
```

The distinction between stage 2 and stage 3 mattered more than expected. Coercion fixes
*container* problems — evidence returned as a bare string instead of `{text}`, a missing
array, `due_date` instead of `dueAt`, confidence returned as `90` instead of `0.9`. These
are formatting quirks, and rejecting the whole response over them would be brittle.

Coercion never touches *content*. It never invents a date, an amount or a quote. The
boundary is: if the model expressed something in an awkward shape, reshape it; if the
model did not express something, it does not exist.

Stage 3 then rejects hard. An unknown commitment type is a failure, not something to map
to "task". An unparseable date is a failure, not something to guess. **A wrong deadline is
worse than no deadline** — that sentence resolved several design arguments.

## Decision: evidence must be verifiable, not just present

Requiring the model to supply a quote is easy and nearly worthless on its own, because a
model that will hallucinate a deadline will happily hallucinate a quote supporting it.

So `isEvidenceGrounded()` checks every quote against the actual source text. Exact
substring match after whitespace and smart-quote normalisation; failing that, a
word-overlap check at 85% within the source, which tolerates a model reflowing whitespace
or trimming a clause but not one writing a new sentence.

Ungrounded quotes are dropped and the card shows **"Evidence unavailable"**. That was a
deliberate product choice: an honest gap is more useful than a fabricated citation, and
it tells the user precisely where to be sceptical.

The dropped count is logged (`droppedEvidence`), which turned out to be a decent
health signal for a prompt change.

## Decision: the AI has no mutation tools

The spec says the AI must never claim it completed something it did not. The obvious
implementation is a strongly worded prompt. Prompts leak.

The structural fix: the tool registry contains only read-only tools. There is no
`completeAction` for the model to call and no code path by which a chat turn can write to
storage. The model cannot claim it changed state without lying about a capability it
demonstrably does not have, and the system prompt tells it to direct the user to the
buttons instead.

The prompt is still there. It is just no longer the only thing standing between the user
and a false claim.

## Decision: context selection runs on the client

This one fought the spec's shape for a while. Section 42 asks for a context-selection
layer between the question and the model. Standard placement is server-side, next to the
database.

But Morrow is local-first: the workspace is in IndexedDB, in the user's browser. The
server has no way to query it. The options were to ship the whole workspace to the server
so it could select from it — which is precisely what section 42 forbids — or move
selection to where the data is.

So `lib/ai/context.ts` runs in the browser. It routes the question to an intent by
keyword, executes the matching read-only tools against the in-memory workspace, and
builds a small payload. The route then re-validates that payload and enforces a size cap,
because a client-built request is still an untrusted request.

Deterministic keyword routing rather than embeddings: a personal workspace has tens of
records, not millions, and a rule you can read beats a similarity score you cannot debug.
The UI even surfaces which rule fired ("Morrow is reading upcoming deadlines…"). A vector
database here would have been cost and complexity in exchange for nothing.

## Decision: no Mongoose, despite the spec naming it

The spec asks for MongoDB Atlas + Mongoose, and also for a local-first MVP that works
without a paid service, and also for minimal dependencies. Those pull apart.

Installing Mongoose to satisfy the letter of the requirement would add roughly 10MB of
dependency that no code path touches, since every byte of user data lives in the browser.

What actually matters about that requirement is the *seam*: can persistence move to a
server without rewriting the UI? So `lib/storage/repository.ts` defines
`WorkspaceRepository`, two implementations satisfy it, both are held to the same contract
by a shared test suite, and the UI depends only on the interface. A Mongo-backed
implementation is a new file.

This is a deviation and it is flagged in the README rather than buried. If the intent was
literally "prove you can wire Mongoose", the seam is where it would go.

## Decision: hand-built UI primitives

No component library. The app needs buttons, badges, a card, a disclosure, a modal
drawer and about eighteen icons. That is a few hundred lines, against a dependency that
would dominate the bundle and impose its own design language on a product whose brief
explicitly says *do not look like generic AI software*.

The one place this cost real effort was the mobile drawer: focus trap, Escape handling,
focus restoration and scroll locking, all written by hand. Worth it, and it is genuinely
correct — which is not something you get for free from a library either.

---

## Bugs worth recording

### The state-updater race that unit tests could not see

The worst bug in the build, and it survived a green test suite.

`transition()` looked like this:

```ts
let updated: Commitment | undefined;
setCommitments((prev) => prev.map((c) => {
  if (c.id !== id) return c;
  updated = rule(c, now);   // side effect inside an updater
  return updated;
}));
if (updated) await persist(...);   // usually undefined
```

A React state updater is not guaranteed to have run by the time execution continues past
`setState`. So `updated` was frequently still `undefined`, the persist call was skipped
entirely, and completing an action updated the screen but never touched IndexedDB. On
reload, the change was gone.

The component tests asserted persistence and **passed**, because under React Testing
Library `act()` flushes updates early enough that the closure variable happened to be
assigned in time. The bug only appeared in a real browser, under real concurrent
scheduling.

Found by clicking Complete in the browser and reloading. `analyzeSource()` had the same
flaw — it read the target source out of an updater, so with different timing it would
have returned early and never analyzed anything at all.

Both now read from current state before updating. Two lessons: a state updater must be
pure, and *a green suite is evidence, not proof*. Manual verification of the actual
product caught what 165 tests did not.

### Stop did not stop, and the test harness hid why

The streaming stop tests failed against a stubbed `Response`. The client called
`reader.read()` and simply waited — aborting the signal did nothing, because the client
relied entirely on `fetch` tearing down the body stream, which a hand-built `Response`
never does.

The first instinct was to blame the harness. Real `fetch` does error the stream on abort,
so production was arguably fine.

But "arguably fine" is doing a lot of work there. A pending `read()` is not guaranteed to
settle the instant the signal fires, and Stop needs to commit the partial answer
*immediately* — the user pressed a button. So `streamChat` now races `read()` against an
explicit abort promise. Better product behaviour, and testable, which is not a
coincidence: the thing that was hard to test was the thing that was underspecified.

### Accessible names concatenated without spaces

A test asserted the Complete button was named "Complete Pay electricity bill". It failed.
The computed name was `"CompletePay electricity bill"` — the leading space in
`<span className="sr-only"> {title}</span>` is trimmed during accessible-name
computation, so a screen reader would read a mangled word.

The instinct was to relax the assertion. That would have shipped the defect. The pattern
was wrong, not the test: every action control now carries an explicit `aria-label`
(`Complete Pay electricity bill`, `Snooze Pay electricity bill for 1 day`), which is both
correct and clearer than concatenating visible text with hidden text.

Same fix removed a second problem: the evidence toggle's name had absorbed the confidence
label, producing `"Why Morrow flagged thisHigh confidence"`. The confidence text moved
out of the button.

### Lint caught three `setState`-in-effect patterns

`react-hooks/set-state-in-effect` flagged the "read the clock after mount to avoid a
hydration mismatch" pattern on two pages, plus "close the drawer when the route changes".

Both were suppressible. Neither should have been.

The clock: `status === "ready"` is only reachable on the client, because it is set by the
provider's load effect. So past that guard, `new Date()` during render is hydration-safe
by construction — no state, no effect, and it refreshes on every render, which is what
relative dates want anyway.

The drawer: instead of an effect closing it on navigation, the drawer records the route it
was opened on and `open && at === pathname` derives the answer. Browser back/forward
closes it for free.

Both are less code than the versions that needed suppressing. The lint rule was right
twice.

---

## Things that changed direction mid-build

**The card was going to show evidence expanded by default.** Trust is the core feature,
so surface it. Rendered with five demo cards, it was unreadable — the page became a wall
of quotes and the actual actions disappeared. Collapsed by default, one click away, with
the confidence label always visible so you can see *whether* to look.

**The Inbox was going to be tabbed** (Paste / Upload). Collapsed into one form that
accepts both, because the tabs were a decision the user had no reason to care about.

**Community was nearly cut.** The spec permits skipping it if it compromises the core
loop. It survived because importing a workflow could reuse the existing pipeline exactly:
a workflow becomes a real source with real commitments and real evidence, so it costs
almost no new concepts. The honest limitation — publishing is local to your browser — is
stated on the page rather than implied away.

---

## What I would do differently

**Verify in the browser earlier.** The persistence bug existed for hours behind a green
suite. One click-and-reload would have caught it immediately. Unit tests verify the units;
they do not verify the product.

**Type the fetch mocks properly from the start.** Three `as [string, RequestInit]` casts
became three TypeScript errors later. Cheap to fix, avoidable.

**Reach for derivation before state.** Every `setState` the linter rejected had a simpler
derived form. That is a pattern, not three coincidences.

## What worked

Building the domain layer first — `dates.ts`, `commitments.ts`, `queries.ts` — before any
UI. By the time components existed there was nothing left for them to decide. No component
in this codebase knows what "overdue" means, and the temporal logic has ~40 tests against
a fixed clock.

Writing the validation layer against adversarial input from the start, rather than adding
it once the happy path worked. The evidence-grounding check would almost certainly not
have been built later; it is the kind of thing that only gets written while you are
already thinking about how the model lies.

---

## Phase 2: globalisation, theming, and product-visual redesign

A later pass took Morrow from the capstone MVP toward a broader product: global currency,
light/dark theming, a more conversational Ask Morrow, broader file support, and a redesign
of Inbox/Sources/Actions/Settings around the product's real transformation — source to
understanding to commitments to actions — rather than leaving that relationship implicit.

### The lesson that repeated itself

The same mistake as before, in a new place. Today's redesign moved the dynamic
"N things need your attention" copy out of the `h1` and into a new `MorrowInsight` panel.
Unit tests, typecheck, lint and the production build all passed. Nine E2E assertions across
two spec files were still looking for that text as a *heading* — they had no reason to run
differently, since nothing about them had changed; the product had moved out from under
them. The break was only found when the full E2E suite ran a few commits later, for an
unrelated reason (verifying the Sources redesign hadn't broken anything).

The fix was mechanical once found. The habit worth naming is: **a UI copy change is a
contract change**, and only the test suite that actually renders the page and reads its
accessible structure will catch a broken contract. Unit tests exercise the function that
computes the insight text; they cannot know that a different part of the page used to
promise that same text lived in an `h1`. This is the second time in this project a green
suite meant "the units are fine," not "the product is fine" — worth treating as a pattern,
not a coincidence, and running E2E after any commit that touches page-level headings or
copy that other tests might be locating by, not just at the end of a work session.

### Deciding what NOT to build

The spec's "action detail" section describes a conceptual `/actions/[id]` page: status,
due date, source, why, evidence. Every one of those fields was already present on the
existing `CommitmentCard` — due badge, "Created from" link, an evidence disclosure toggle.
Building a second route to show the same five fields again would have been net-negative:
a second place for the same data to drift out of sync, for a user who already sees all of
it without navigating away. The card's "Created from" line was widened visually (a label
matching the weight of "Why Morrow flagged this") instead — same information, no new route,
no new state to keep correct.

The same reasoning shaped Settings: the spec suggested Profile, AI-behaviour and Timezone
categories. Morrow has no accounts, no per-user AI tuning, and reads locale/timezone from
the browser rather than a manual picker. Rather than add three settings that control
nothing, the page states plainly that locale/timezone are automatic and leaves Profile and
AI-behaviour out entirely. A settings page with fewer, all-real controls is more
trustworthy than one padded to match a category list.

### Multi-file upload: one source per file, not one merged blob

The natural-seeming implementation of "let people attach several files at once" is to
concatenate all their extracted text into one Source. That was rejected: evidence grounding
checks a quote against *one* source's text, and two unrelated documents sharing a source
would let a quote from document A ground a commitment that was actually about document B —
a correctness bug hiding inside a convenience feature. Each file becomes its own Source,
analyzed independently. Typed text still merges into a single attached file (the original,
already-tested behaviour), but with two or more files it becomes its own separate item.

### classifyFile's real boundary was narrower than the error message implied

Before this pass, any file extension `classifyFile` didn't specifically recognise was
rejected with an error that said "Audio and video are out of scope" — technically true for
actual audio/video, misleading for a `.zip` or `.pages` file that had simply never been
enumerated. The fix inverted the check: explicitly reject only audio/video extensions and
MIME prefixes, and accept everything else, either through a real extraction path or as
`"unextractable"`. The lesson generalises past file types — a validation boundary phrased
as "reject anything not on the allow-list" silently grows stricter as reality grows more
varied than the list; phrasing it as "reject the one real disqualifier" doesn't.
