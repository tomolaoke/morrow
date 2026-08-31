/**
 * Demo workspace.
 *
 * Clearly-labelled sample data so a reviewer can understand Morrow in seconds,
 * and so the product is explorable even without a Groq API key configured.
 *
 * These are fictional documents. No real person's information appears here.
 *
 * The analyses below are pre-computed rather than generated at load time —
 * they are what Morrow's pipeline produces for these documents. Every evidence
 * quote is a verbatim substring of its source content, so the demo passes the
 * same evidence-grounding check as real AI output.
 */

import { addDays, startOfDay } from "./dates";
import type { Commitment, Source } from "./types";

const DEMO_MODEL = "demo (pre-computed)";

/** ISO date N days from today, at a fixed hour so demos are reproducible. */
function due(now: Date, days: number, hour = 17): string {
  const d = addDays(startOfDay(now), days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

/** ISO timestamp N hours in the past, for "captured at" ordering. */
function captured(now: Date, hoursAgo: number): string {
  return new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
}

/** Human date used inside demo document text, e.g. "3 September 2026". */
function longDate(now: Date, days: number): string {
  return addDays(startOfDay(now), days).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export type DemoWorkspace = { sources: Source[]; commitments: Commitment[] };

/**
 * Builds the demo workspace relative to `now`, so the temporal buckets
 * (overdue / today / tomorrow / this week) are always meaningful rather than
 * a wall of stale dates.
 */
export function buildDemoWorkspace(now: Date = new Date()): DemoWorkspace {
  const sources: Source[] = [];
  const commitments: Commitment[] = [];

  /* --- 1. Electricity bill — overdue, money ---------------------------- */

  const billContent = `IKEJA ELECTRIC — STATEMENT OF ACCOUNT (DEMO)

Account: 4471-2280-11
Meter: 62119003841
Billing period: 1 - 31 August 2026

Previous balance: NGN 0.00
Current charges: NGN 38,400.00
Total due: NGN 38,400.00

Payment is due no later than ${longDate(now, -1)}. A late payment surcharge of 5% is applied to balances outstanding after the due date, and supply may be interrupted where an account remains unpaid for 14 days beyond the due date.

Pay via the IE mobile app, any partner bank, or USSD. Quote your account number as the payment reference.

This is a demonstration document created for Morrow. It is not a real bill.`;

  const bill: Source = {
    id: "demo_src_electricity",
    title: "Electricity statement — August",
    kind: "text",
    content: billContent,
    charCount: billContent.length,
    createdAt: captured(now, 26),
    analysis: {
      status: "analyzed",
      model: DEMO_MODEL,
      promptVersion: "analyze-source@1",
      analyzedAt: captured(now, 26),
      summary:
        "An electricity statement for August totalling NGN 38,400. The due date has passed, and the account carries a 5% late surcharge with a disconnection risk after 14 days.",
      attentionItems: [
        {
          title: "Late surcharge already applies",
          detail:
            "The due date has passed, so a 5% surcharge is now added to the balance.",
          severity: "high",
          evidence: [
            {
              text: "A late payment surcharge of 5% is applied to balances outstanding after the due date",
            },
          ],
        },
        {
          title: "Supply can be interrupted",
          detail:
            "Non-payment for 14 days past the due date puts the supply at risk.",
          severity: "medium",
          evidence: [
            {
              text: "supply may be interrupted where an account remains unpaid for 14 days beyond the due date",
            },
          ],
        },
      ],
      questions: [],
    },
  };
  sources.push(bill);

  commitments.push({
    id: "demo_cmt_electricity",
    sourceId: bill.id,
    title: "Pay electricity bill",
    description:
      "Account 4471-2280-11. Quote the account number as the payment reference.",
    type: "payment",
    priority: "high",
    dueAt: due(now, -1),
    amount: { value: 38400, currency: "NGN" },
    confidence: 0.96,
    evidence: [
      { text: "Total due: NGN 38,400.00" },
      { text: `Payment is due no later than ${longDate(now, -1)}` },
    ],
    status: "open",
    createdAt: captured(now, 26),
    updatedAt: captured(now, 26),
  });

  /* --- 2. Employment contract — review + decision --------------------- */

  const contractContent = `OFFER OF EMPLOYMENT (DEMO)

Position: Frontend Engineer
Employer: Northbridge Systems Ltd
Start date: ${longDate(now, 21)}

1. REMUNERATION
Gross annual salary of NGN 9,600,000, payable monthly in arrears on the 28th of each month.

2. PROBATION
The first six (6) months of employment constitute a probationary period, during which either party may terminate on one (1) week's notice.

3. NOTICE
After probation, the Employee shall give three (3) months' written notice of resignation. The Employer shall give one (1) month's notice of termination.

4. INTELLECTUAL PROPERTY
All work product created during the term of employment, whether or not created during working hours, shall vest in the Employer.

5. ACCEPTANCE
This offer remains open for acceptance until ${longDate(now, 1)}. Please return a signed copy before that date.

This is a demonstration document created for Morrow. It is not a real contract.`;

  const contract: Source = {
    id: "demo_src_contract",
    title: "Employment offer — Northbridge Systems",
    kind: "file",
    fileName: "northbridge-offer.pdf",
    mimeType: "application/pdf",
    content: contractContent,
    charCount: contractContent.length,
    createdAt: captured(now, 20),
    analysis: {
      status: "analyzed",
      model: DEMO_MODEL,
      promptVersion: "analyze-source@1",
      analyzedAt: captured(now, 20),
      summary:
        "An offer of employment as a Frontend Engineer at NGN 9,600,000 gross per year. Acceptance closes tomorrow. Two terms are asymmetric in the employer's favour: the notice period and the intellectual property clause.",
      attentionItems: [
        {
          title: "Notice periods are asymmetric",
          detail:
            "You would owe three months' notice; the employer owes one. That is a three-to-one imbalance worth raising before signing.",
          severity: "high",
          evidence: [
            {
              text: "the Employee shall give three (3) months' written notice of resignation. The Employer shall give one (1) month's notice of termination",
            },
          ],
        },
        {
          title: "IP clause covers work made outside working hours",
          detail:
            "As written, personal side projects created during employment could vest in the employer.",
          severity: "high",
          evidence: [
            {
              text: "All work product created during the term of employment, whether or not created during working hours, shall vest in the Employer",
            },
          ],
        },
      ],
      questions: [
        "Is the three-month resignation notice negotiable down to one month?",
        "Can the IP clause be limited to work related to the employer's business?",
      ],
    },
  };
  sources.push(contract);

  commitments.push(
    {
      id: "demo_cmt_contract_decide",
      sourceId: contract.id,
      title: "Accept or decline the Northbridge offer",
      description:
        "The offer lapses if a signed copy is not returned before the acceptance date.",
      type: "decision",
      priority: "high",
      dueAt: due(now, 1, 12),
      confidence: 0.94,
      evidence: [
        { text: `This offer remains open for acceptance until ${longDate(now, 1)}` },
      ],
      status: "open",
      createdAt: captured(now, 20),
      updatedAt: captured(now, 20),
    },
    {
      id: "demo_cmt_contract_review",
      sourceId: contract.id,
      title: "Review the notice and IP clauses before signing",
      description:
        "Clause 3 and clause 4 are the two terms most worth negotiating.",
      type: "review",
      priority: "high",
      dueAt: due(now, 0, 18),
      confidence: 0.88,
      evidence: [
        {
          text: "All work product created during the term of employment, whether or not created during working hours, shall vest in the Employer",
        },
      ],
      status: "open",
      createdAt: captured(now, 20),
      updatedAt: captured(now, 20),
    },
  );

  /* --- 3. Interview invitation — appointment -------------------------- */

  const interviewContent = `Subject: Technical interview — Meridian Labs (DEMO)

Hello,

Thank you for applying for the Senior Frontend Engineer role. We would like to invite you to a technical interview.

Date: ${longDate(now, 3)}
Time: 14:00 (WAT)
Duration: 90 minutes
Format: Video call, link to follow

The session covers a live coding exercise and a system design discussion. Please confirm your attendance by replying to this email within 48 hours.

Come prepared to talk through a project you have shipped end to end.

This is a demonstration message created for Morrow. It is not a real invitation.`;

  const interview: Source = {
    id: "demo_src_interview",
    title: "Interview invitation — Meridian Labs",
    kind: "text",
    content: interviewContent,
    charCount: interviewContent.length,
    createdAt: captured(now, 8),
    analysis: {
      status: "analyzed",
      model: DEMO_MODEL,
      promptVersion: "analyze-source@1",
      analyzedAt: captured(now, 8),
      summary:
        "An invitation to a 90-minute technical interview with Meridian Labs, covering live coding and system design. Attendance must be confirmed within 48 hours of the message.",
      attentionItems: [],
      questions: ["The video call link has not been sent yet."],
    },
  };
  sources.push(interview);

  commitments.push(
    {
      id: "demo_cmt_interview_confirm",
      sourceId: interview.id,
      title: "Confirm attendance for the Meridian Labs interview",
      description: "Reply to the email. The window is 48 hours from the message.",
      type: "follow_up",
      priority: "high",
      dueAt: due(now, 0, 20),
      confidence: 0.91,
      evidence: [
        { text: "Please confirm your attendance by replying to this email within 48 hours" },
      ],
      status: "open",
      createdAt: captured(now, 8),
      updatedAt: captured(now, 8),
    },
    {
      id: "demo_cmt_interview_attend",
      sourceId: interview.id,
      title: "Technical interview — Meridian Labs",
      description: "90 minutes: live coding exercise and system design discussion.",
      type: "appointment",
      priority: "high",
      dueAt: due(now, 3, 14),
      confidence: 0.95,
      evidence: [{ text: "Duration: 90 minutes" }, { text: "Time: 14:00 (WAT)" }],
      status: "open",
      createdAt: captured(now, 8),
      updatedAt: captured(now, 8),
    },
  );

  /* --- 4. Internet renewal — renewal, auto-charge ---------------------- */

  const renewalContent = `Spectranet — subscription renewal notice (DEMO)

Plan: Unlimited 15Mbps
Current cycle ends: ${longDate(now, 5)}
Renewal amount: NGN 22,500

Your plan will renew automatically using the card ending 4419 unless auto-renewal is cancelled at least 24 hours before the cycle ends.

Upgrading to the 25Mbps plan before renewal costs an additional NGN 7,000 per month.

This is a demonstration notice created for Morrow. It is not a real renewal.`;

  const renewal: Source = {
    id: "demo_src_internet",
    title: "Internet subscription renewal",
    kind: "text",
    content: renewalContent,
    charCount: renewalContent.length,
    createdAt: captured(now, 5),
    analysis: {
      status: "analyzed",
      model: DEMO_MODEL,
      promptVersion: "analyze-source@1",
      analyzedAt: captured(now, 5),
      summary:
        "An internet subscription renews automatically for NGN 22,500 at the end of the current cycle. Cancelling or changing the plan requires acting at least 24 hours beforehand.",
      attentionItems: [
        {
          title: "Charges automatically unless cancelled in advance",
          detail:
            "The card on file is charged unless auto-renewal is cancelled with at least 24 hours to spare.",
          severity: "medium",
          evidence: [
            {
              text: "Your plan will renew automatically using the card ending 4419 unless auto-renewal is cancelled at least 24 hours before the cycle ends",
            },
          ],
        },
      ],
      questions: [],
    },
  };
  sources.push(renewal);

  commitments.push({
    id: "demo_cmt_internet",
    sourceId: renewal.id,
    title: "Decide whether to renew or change the internet plan",
    description:
      "Auto-renewal charges the card ending 4419. Cancelling or upgrading must happen at least 24 hours before the cycle ends.",
    type: "renewal",
    priority: "medium",
    dueAt: due(now, 4, 12),
    amount: { value: 22500, currency: "NGN" },
    confidence: 0.87,
    evidence: [
      { text: "Renewal amount: NGN 22,500" },
      { text: `Current cycle ends: ${longDate(now, 5)}` },
    ],
    status: "open",
    createdAt: captured(now, 5),
    updatedAt: captured(now, 5),
  });

  /* --- 5. Freelance invoice — follow-up, already completed ------------- */

  const invoiceContent = `INVOICE MR-0142 (DEMO)

Bill to: Halden & Co
Issued: ${longDate(now, -30)}
Terms: Net 30

Design system audit and component rebuild — NGN 450,000

Total: NGN 450,000
Payable within 30 days of the issue date. Balances outstanding beyond the payment terms accrue interest at 2% per month.

This is a demonstration invoice created for Morrow. It is not a real invoice.`;

  const invoice: Source = {
    id: "demo_src_invoice",
    title: "Invoice MR-0142 — Halden & Co",
    kind: "text",
    content: invoiceContent,
    charCount: invoiceContent.length,
    createdAt: captured(now, 60),
    analysis: {
      status: "analyzed",
      model: DEMO_MODEL,
      promptVersion: "analyze-source@1",
      analyzedAt: captured(now, 60),
      summary:
        "An invoice to Halden & Co for NGN 450,000 on Net 30 terms. The payment window closes today, and overdue balances accrue 2% monthly interest.",
      attentionItems: [
        {
          title: "Overdue balances accrue interest",
          detail: "2% per month applies once the payment terms are exceeded.",
          severity: "medium",
          evidence: [
            {
              text: "Balances outstanding beyond the payment terms accrue interest at 2% per month",
            },
          ],
        },
      ],
      questions: [],
    },
  };
  sources.push(invoice);

  commitments.push(
    {
      id: "demo_cmt_invoice_chase",
      sourceId: invoice.id,
      title: "Chase payment for invoice MR-0142",
      description: "Net 30 terms expire today. NGN 450,000 outstanding from Halden & Co.",
      type: "follow_up",
      priority: "medium",
      dueAt: due(now, 0, 16),
      amount: { value: 450000, currency: "NGN" },
      confidence: 0.82,
      evidence: [
        { text: "Total: NGN 450,000" },
        { text: "Payable within 30 days of the issue date" },
      ],
      status: "open",
      createdAt: captured(now, 60),
      updatedAt: captured(now, 60),
    },
    {
      // One completed item so the Completed view is not empty on first look.
      id: "demo_cmt_invoice_send",
      sourceId: invoice.id,
      title: "Send invoice MR-0142 to Halden & Co",
      type: "task",
      priority: "medium",
      dueAt: due(now, -30, 10),
      confidence: 0.9,
      evidence: [{ text: "Bill to: Halden & Co" }],
      status: "completed",
      createdAt: captured(now, 60),
      updatedAt: captured(now, 58),
      completedAt: captured(now, 58),
    },
  );

  return { sources, commitments };
}

/** Ids used by the demo, so Settings can tell demo data from real data. */
export function isDemoRecord(id: string): boolean {
  return id.startsWith("demo_");
}
