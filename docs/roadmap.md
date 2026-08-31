# Roadmap

What exists, what comes next, and what the architecture already anticipates.

Nothing below is implemented except where marked **shipped**.

---

## V1 — the capstone build (shipped)

The complete loop, end to end:

- Ingestion: paste text, upload TXT / Markdown / PDF
- AI analysis into structured commitments, validated in four stages
- Evidence verified against the source, with honest gaps
- Actions: complete, reopen, snooze, dismiss, with deterministic temporal grouping
- Ask Morrow: streaming chat grounded in the workspace, with stop and preservation
- Sources: summary, attention items, open questions, original text
- Local-first persistence in IndexedDB
- Community workflow templates: browse, use, publish (local)
- Demo workspace usable with no API key
- Responsive from 320px, WCAG 2.1 AA target, 165 tests plus E2E

## V1.1 — making it a habit

The theme is removing the step that relies on the user remembering.

**Authentication.** Required by everything else here. The repository interface is where
per-user storage attaches; no UI changes.

**Cloud sync.** A `MongoRepository` or `HttpRepository` satisfying `WorkspaceRepository`.
The seam already exists and is exercised by two implementations under one contract test —
this is the payoff for that discipline.

**Email ingestion.** The highest-value feature in this list, and arguably the one that
decides whether Morrow works as a product. Manual capture is friction, and friction is
where products die. If bills and contracts arrive automatically and Morrow surfaces what
matters unprompted, the retention loop closes without depending on the memory the user
came here to stop relying on.

**Calendar.** Push appointments and deadlines outward, so Morrow feeds the tool people
already check.

**Notifications.** "Due tomorrow" is worth nothing if nobody opens the app. Requires
accounts, and requires restraint — a product about reducing noise must not become noise.

**Search.** Trivial now, necessary at a few hundred sources.

## V2 — broader input, deeper understanding

**OCR and images — shipped, optional (see README's "OCR for photographed documents").**
Photographed bills and receipts are read via OCR.space's free tier when
`OCR_SPACE_API_KEY` is set; without it, images are still captured and the app says
plainly it can't read them yet. The extraction pipeline stayed unchanged — only the
text-acquisition step for one file kind is new, which is exactly why `/api/extract` was
already a separate route. Scanned/image-only PDFs are not yet covered — see
`README.md`'s Limitations.

**Voice capture.** "Remind me the landlord wants notice by the 15th."

**DOCX.** Same extraction seam.

**AI memory across sources.** Recognising that this month's bill is the same account as
last month's, that this contract amends an earlier one. Turns a list of documents into a
picture of a situation. This is where a vector store might genuinely earn its place —
deliberately not before.

**Advanced automations.** "When an invoice goes 7 days past due, create a follow-up." The
read-only tool architecture would need mutation tools, and those need the same rigour the
read path got: explicit confirmation, and never letting the model claim an action it did
not take.

**Shared workspaces.** A household or a two-person business sharing obligations.

## V3 — always present

- **PWA** — installable, home-screen presence
- **Offline-first** — mostly true already; the workspace is local. Needs a sync
  reconciliation strategy once V1.1 lands
- **Push notifications**

## Future mobile

A separate product, not a port: React Native with WatermelonDB, iOS and Android.

The reasoning is that the mobile use case is different in kind. Phone capture is a
photograph of a bill in a hallway; desktop is reading a contract before signing. Sharing a
codebase would compromise both. The domain layer is portable TypeScript with no
dependencies, so the business rules move over unchanged — the interface does not.

Explicitly not started.

---

## Business model

Documented as plausible, not validated. No pricing has been tested with anyone, and none
is implemented.

| Tier | Shape |
|---|---|
| Free | Basic action intelligence, limited analyses per month |
| Pro | Higher limits, sync, automations, email ingestion |
| Teams | Shared workspaces and workflows |
| Marketplace | Premium workflow templates, revenue shared with authors |

The honest position: nobody has paid for this and nobody has been asked. The free tier
would need to be genuinely useful, because the product's value only becomes visible after
it catches something you would have missed — which takes weeks.

Billing is deliberately absent from the capstone.

---

## What would change the plan

**If manual capture proves too much friction**, email ingestion moves ahead of everything
including authentication, because nothing else matters if the loop does not close.

**If extraction accuracy proves insufficient** on real-world documents, the work becomes
prompt iteration, a stronger model, or a document-type-specific extraction path — not new
features. Trust is the product, and a broader product built on unreliable extraction is
worth less than a narrow reliable one.

**If people use it mainly for contracts rather than bills**, the attention-items feature
(unusual terms, asymmetric clauses) becomes the headline rather than a supporting detail,
and the roadmap shifts toward clause analysis.

None of these are known yet. The V1 build exists to find out.
