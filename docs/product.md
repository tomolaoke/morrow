# Product

## Thesis

The consequential part of a document is usually one sentence, and it is usually not the
first one.

A bill's due date sits below the account summary. A contract's notice period is clause 3.
A renewal notice mentions a 24-hour cancellation window in the second paragraph. Nothing
is hidden — it is buried, and burial is enough.

## The gap

Two categories of tool exist on either side of the problem, and neither covers it:

| Tool | Answers | Missing |
|---|---|---|
| Summarizers | "What does this say?" | You still have to decide what to do |
| Todo apps | "What did you decide to do?" | You must already have read and understood it |

The unserved step is between them: **read this and tell me what it obliges me to do.**

That is the wedge. Not "AI for productivity" — one specific transformation, from document
to obligation, done reliably enough to trust.

## The fundamental unit

Not the document. The **commitment**: something a person must do, pay, decide, attend,
renew or review, which emerged from a document and retains a pointer back to the sentence
that created it.

```
Source -> AI understanding -> Commitments -> Actions -> Completion
```

That last clause — the pointer back — drives most of the architecture. It is why evidence
is verified rather than merely requested, and why `sourceId` survives every status change.

## Who this is for

People who receive a steady stream of consequential documents and have no back office:

- **Freelancers and contractors** — client contracts, invoices sent and unpaid, renewals
- **Small business owners** — supplier terms, utility bills, compliance notices
- **Households** — bills, subscriptions, school and insurance paperwork
- **Anyone about to sign something** they have not read closely enough

The common thread is not volume. An enterprise has people whose job this is. These users
have themselves, at 11pm, with a PDF.

## Why someone comes back

The retention loop:

```
Something important arrives
        ↓
Morrow understands it
        ↓
Morrow tells me what matters
        ↓
I act
        ↓
Morrow remembers
        ↓
Something else arrives
```

The loop only closes if Morrow is where you already look to know what is due. That is why
Today leads with what needs attention rather than a dashboard of counters, and why
completed work leaves the view instead of accumulating.

Honest assessment: the loop currently depends on the user remembering to bring documents
to Morrow. Email and calendar ingestion (V1.1) is what would close it properly, by
removing the step that relies on the user's memory — which is the exact faculty the
product exists to compensate for.

## Trust is the product

Morrow's claim is that a deadline on a card is really in your document. If that is
unreliable, the product is worse than nothing: it replaces "I should check this" with
false confidence.

So three decisions all serve trust over capability:

**Evidence is verified, not requested.** Every quote is searched for in the source, and
quotes that are not there are dropped, showing "Evidence unavailable". A model that
hallucinates a deadline will hallucinate a quote for it, so asking is not enough.

**Absence beats a guess.** An unparseable date is dropped, never inferred. A missing
deadline is visibly missing and prompts investigation. A wrong one is invisible and
trusted.

**The AI cannot claim it acted.** It has no mutation tools — structurally, not just by
instruction. It can tell you what to do; it can never tell you it did it.

Consequence: Morrow will sometimes show less than it could. That is the correct trade for
a product whose output people rely on for money and legal terms.

## Design position

The brief was explicit: do not look like generic AI software. No purple gradient hero, no
glowing orb, no three feature cards.

Morrow is dark-first, restrained and information-dense where density helps. Colour is
reserved for status and never carries meaning alone. Amounts are set in a monospaced face
because money should align and be scannable. Motion is minimal and fully removable.

The intended feeling is *serious software for consequential things* — closer to a
professional tool than a consumer app, because the documents it handles are bills and
contracts.

## Scope discipline

What was deliberately not built, and why:

| Not built | Reason |
|---|---|
| Accounts and sync | Local-first proves the loop with no signup friction and no cost |
| Email/calendar ingestion | The single highest-value next feature, but it needs auth first |
| Full OCR pipeline (scanned PDFs, batch, receipt-specific parsing) | Shipped a real slice instead — single photographed images via OCR.space's free tier, optional, gated on `OCR_SPACE_API_KEY`. Scanned PDFs and receipt-specific structured parsing are still out of scope |
| A social community | The brief warns against it, and it would not serve the wedge |
| Billing | Premature — there is no validated willingness to pay yet |
| Vector search | A personal workspace has tens of records, not millions |

The capstone brief asked for a small, complete application rather than a broad, shallow
one. Every surface in Morrow does something real; nothing is a placeholder dressed as a
feature.

## Honest assessment

**What is genuinely good.** The extraction-to-action loop works and is trustworthy. The
evidence mechanism is a real differentiator, not a demo feature. The domain layer is clean
enough to build on for a long time.

**What is unproven.** Whether people will bring documents to Morrow habitually. Manual
capture is friction, and friction is where products die. The loop as built requires the
user to remember — which is precisely what they came to Morrow to stop doing.

**What would decide it.** Email ingestion. If documents arrive automatically and Morrow
surfaces what matters without being asked, the loop closes on its own. That is the real
V2 bet, and everything in V1 exists to prove the extraction is worth automating.
