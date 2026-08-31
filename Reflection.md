# Reflection

What building Morrow taught me, including the parts that did not go well.

---

## The central lesson: constraining the model is the engineering

The instinct with an LLM feature is to make the model better — a longer prompt, more
examples, a bigger model. Most of the real work turned out to be elsewhere: deciding what
happens when the model is wrong, because it will be.

Morrow's most valuable code is not the prompt. It is the four-stage gate every response
passes through, and specifically the two rules that emerged from thinking about failure
rather than success:

**A wrong deadline is worse than no deadline.** So an unparseable date is dropped, never
guessed. A missing deadline is visibly missing and the user investigates. A wrong one is
invisible and trusted, and the product actively causes the harm it exists to prevent.

**The model cannot supply its own proof.** Asking for a supporting quote is easy and
nearly worthless alone — a model that hallucinates a date will hallucinate a quote for
it. Verifying that quote against the source is what makes it mean anything. That check is
about forty lines and it carries the product's entire credibility.

The general shape: with a probabilistic component, the interesting design question is not
"how do I make it right more often" but "what is true regardless of whether it is right".

## Structure beats instruction

The spec says the AI must never claim it completed something it did not. The obvious
implementation is a strongly worded prompt, and prompts leak.

The alternative was to remove the capability. The tool registry contains only read-only
tools; there is no code path from a chat turn to a write. The model cannot make a false
claim about changing state without lying about a capability it demonstrably does not
have.

This reframed how I think about AI safety at the application level. A prompt is a request.
An architecture is a guarantee. Where you can convert one into the other, do.

## A green test suite is evidence, not proof

The worst bug in the build survived 165 passing tests.

`transition()` read a value assigned inside a React state updater. Updaters are not
guaranteed to have run by the time execution continues, so the persist call was usually
skipped: completing an action updated the screen and never touched IndexedDB, and the
change vanished on reload.

The component tests asserted persistence and passed, because React Testing Library's
`act()` flushes updates early enough to hide the race. The bug only appeared under real
browser scheduling.

I found it by clicking Complete in a browser and pressing reload — thirty seconds of
manual work that the entire suite could not substitute for. `analyzeSource()` had the
same flaw and would have failed more severely.

What I take from it is narrower than "write better tests". It is that tests verify the
units and the product is not the units. The habit worth keeping is: after building
something, use it, in the real thing, the way a person would.

## The linter was right three times

`react-hooks/set-state-in-effect` flagged three patterns I had reasons for. All three
reasons were wrong, and every fix was less code:

- Reading the clock after mount to avoid hydration mismatch → the workspace's `ready`
  state is only reachable on the client, so reading it during render is safe by
  construction
- Closing the drawer on route change → derive `open && openedAt === pathname`, and
  browser back/forward works for free

The pattern: when I reach for `useEffect` + `setState`, I am usually about to store
something I could derive. Suppressing the rule would have shipped three worse
implementations.

## Local-first forced better architecture

Putting the workspace in IndexedDB started as a cost constraint — no database bill, no
signup friction. It ended up improving the design.

The server cannot query the workspace, so context selection had to move to the client.
That in turn forced it to be a pure function over an in-memory object, which made the
entire AI context path unit-testable with no network, no database and no model. That is
the best-tested part of the codebase, and it is well-tested *because* of a constraint I
initially saw as a limitation.

It also forced honesty in the UI. Since there is no sync, the app has to say so — in
Settings, and in the empty state of a source that cannot be found. Constraints you cannot
hide get explained instead, which is better for the user than a silent limitation.

## Deviating from a spec, and saying so

The spec named MongoDB Atlas + Mongoose. It also required a local-first MVP usable
without a paid service, and minimal dependencies. Those pull apart, and I chose against
Mongoose: ~10MB of dependency that no code path would touch.

What I think I got right was not the decision but the handling. The seam that matters —
`WorkspaceRepository`, two implementations, one shared contract test — exists and is
exercised. And the deviation is stated in the README, the diary and the reviewer notes,
rather than hoped-over.

The temptation was to install Mongoose unused so the dependency list would look
compliant. That would have been decoration, and worse, it would have implied a capability
that was not there — the same failure mode as an AI claiming it completed an action.
Consistency about that seems worth more than a checkbox.

## What I would do differently

**Verify in the browser continuously, not at the end.** The persistence bug existed for
hours. One manual check per feature slice would have caught it immediately. The same
lesson showed up again later, one level up: an entire accessibility audit had been
passing "18/18, zero violations" while accidentally never testing dark mode at all,
because the audit browser's own light-mode default silently overrode which theme it was
checking. And separately, a Lighthouse re-run kept reporting a bug as unfixed for a while
after the fix actually landed, because a stale server process on the test port was still
silently serving the old build. Both were caught the same way the persistence bug was —
by checking what was actually being served, not trusting that a tool ran meant it ran
against the thing I thought it did.

**Design accessible names deliberately.** Concatenating visible text with an `sr-only`
span produced `"CompletePay electricity bill"` — a real defect, found only because a test
asserted an exact name. Explicit `aria-label`s from the start would have been simpler and
correct.

**Write the failure states first.** The parts of Morrow I am most confident in — the
validation pipeline, `ErrorState` requiring all three questions as props — were built
failure-first. The parts that needed rework were built happy-path-first. Making
`ErrorState` structurally incapable of rendering an unhelpful error is why there is no
"Something went wrong" in this codebase, and that was a five-minute decision with an
outsized payoff.

## The thing I would keep

Making the domain layer real before building any UI. `dates.ts`, `commitments.ts` and
`queries.ts` existed and were tested before a single component. By the time the interface
was built there was nothing left for it to decide.

No component in Morrow knows what "overdue" means. That sounds like a small discipline,
but it is why the temporal logic could be tested exhaustively against a fixed clock, why
DST does not shift a bucket, and why the AI tools and the UI cannot disagree about what
is due today — they call the same function.

The spec's instruction was "the UI should not contain all business rules". The stronger
version I would carry forward is: the UI should contain *no* business rules, and you can
tell you have achieved it when the interesting tests do not need a renderer.
