# Accessibility

Target: **WCAG 2.1 AA**. What is implemented, how it is verified, and what has not been
checked.

---

## Implemented

### Semantic structure

One `h1` per page, via `PageHeader`. Section headings are `h2`, so the hierarchy never
skips a level. E2E asserts exactly one `h1` on every surface.

Landmarks: `<header>`, `<aside>`, `<nav aria-label="Primary">`, `<main id="main">`. Each
content section uses `<section aria-labelledby>` pointing at its heading. Action cards are
`<article aria-labelledby>` so a screen reader can navigate between them.

### Keyboard

Everything interactive is reachable and operable by keyboard. There are no click handlers
on non-interactive elements.

- Skip link is the first focusable element and moves focus to `<main tabindex="-1">`
- The mobile drawer traps Tab and Shift+Tab, closes on Escape, and restores focus to the
  trigger that opened it
- Enter sends a chat message; Shift+Enter inserts a newline
- After sending, focus returns to the composer so a follow-up needs no mouse

### Focus

```css
:focus-visible {
  outline: 2px solid var(--color-accent-soft);
  outline-offset: 2px;
}
```

Never removed anywhere. `:focus:not(:focus-visible)` suppresses the ring only for pointer
users who did not tab there, which keeps it visible for everyone who navigates by keyboard.

### Names and state

Every action control carries an explicit `aria-label` naming its commitment:

```
"Complete Pay electricity bill"
"Snooze Pay electricity bill for 1 day"
"Why Morrow flagged Pay electricity bill"
```

Without this, a screen reader hears "Complete" repeated identically down a list of cards
with no way to tell them apart.

- `aria-current="page"` on the active nav item — colour alone would not convey it
- `aria-expanded` and `aria-controls` on the evidence disclosure
- `aria-busy` on loading buttons
- `role="radiogroup"` with `aria-checked` on the Actions filter, since those are mutually
  exclusive views of one list
- Icons are always `aria-hidden`; meaning comes from adjacent text

### Live regions

- Chat transcript: `role="log"` with `aria-live="polite"`
- Analysis progress: `role="status"` with `aria-live="polite"`, announcing "Reading your
  file…" then "Morrow is reading it and extracting what matters"
- Errors: `role="alert"`
- Loading skeletons: `aria-hidden`, because the surrounding region announces the state and
  a list of empty boxes is noise

### Colour is never the only signal

Every badge states its status in text: "High priority", "Completed", "Overdue",
"Yesterday", "Analysis failed". Removing colour entirely loses no information.

Text contrast against `#030306`:

| Token | Ratio |
|---|---|
| `--color-ink` `#DDDFF5` | ~16.4:1 |
| `--color-ink-soft` `#BABEED` | ~11.6:1 |
| `--color-ink-muted` `#8E93B8` | ~6.2:1 |
| `--color-accent-soft` `#999EF5` | ~7.6:1 |

All exceed the 4.5:1 AA requirement for body text. White on `--color-accent` `#595FF7`
is ~5.1:1.

### Motion

`prefers-reduced-motion: reduce` is honoured globally, and the chat transcript checks it
before auto-scrolling — an auto-scrolling page is disorienting for users who asked for
less motion.

### Forms

Every input has a real `<label>` with `htmlFor`. The content textarea uses
`aria-describedby` for its character counter and `aria-invalid` when over the limit, and
the message states the actual overage rather than a generic error.

### Touch targets

Buttons use `min-height` of 32/40/48px by size; navigation and icon buttons are 44px.

## Verification

**Automated.** axe-core runs against rendered components and fails on any serious or
critical violation (`tests/helpers/axe.ts`), executed both with the evidence disclosure
collapsed and expanded.

**Caught a real defect.** A test asserting the accessible name "Complete Pay electricity
bill" failed: the computed name was `"CompletePay electricity bill"`, because the leading
space in `<span className="sr-only"> {title}</span>` is trimmed during name computation.
The fix was explicit `aria-label`s, not a relaxed assertion. The same pattern had made the
evidence toggle read `"Why Morrow flagged thisHigh confidence"`.

**Manual keyboard pass.** Every surface navigated by keyboard only.

**E2E.** Asserts heading structure, and drives the app through roles and accessible names
rather than CSS selectors — so a broken accessible name breaks the E2E suite too.

## Not verified

Stated plainly, because an unverified claim is worse than an acknowledged gap.

- **No screen-reader pass.** Not tested with NVDA, JAWS or VoiceOver. Automated tooling
  catches roughly 30–50% of real accessibility problems; the rest needs a human with a
  screen reader.
- **No Lighthouse accessibility audit recorded.** The deployment has not been run. The row
  in `DeploymentChecklist.md` is intentionally blank rather than filled with a guess.
- **No testing with real assistive technology users.**
- **Contrast ratios above are calculated, not instrument-measured.**
- **No high-contrast or forced-colors mode testing.**
- **No zoom testing at 200% / 400%**, which AA requires.

## Deliberate decisions

**No component library.** Nothing here comes free from a library, but nothing arrives
broken from one either. The drawer's dialog pattern is implemented directly and is
genuinely correct.

**Explicit labels over concatenated text.** Learned the hard way. `sr-only` spans appended
to visible text produce run-on accessible names.

**The backdrop is not focusable.** The drawer's overlay is `aria-hidden` with
`tabIndex={-1}`: the panel already exposes a labelled Close button, and a second
identical action in the tab order would be noise.

**Confidence as words, not a number.** "High confidence" rather than "0.87" — more
meaningful to everyone, and better for screen readers than a bare decimal.
