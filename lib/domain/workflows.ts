/**
 * Built-in community workflows.
 *
 * Morrow Community is a workflow/template library, not a social network:
 * there are no follows, likes or feeds. A workflow is a reusable checklist a
 * person can import into their own workspace as real actions.
 *
 * These bundled templates are authored content shipped with the app, clearly
 * labelled as such. They are not fabricated user activity.
 */

import type { Workflow } from "./types";

export const WORKFLOW_CATEGORIES = [
  "Freelance",
  "Money",
  "Employment",
  "Admin",
] as const;

export const BUILT_IN_WORKFLOWS: Workflow[] = [
  {
    id: "wfl_builtin_client_onboarding",
    title: "Freelance client onboarding",
    description:
      "The sequence that stops a new client engagement from starting on unclear terms.",
    category: "Freelance",
    author: "Morrow",
    createdAt: "2026-01-01T00:00:00.000Z",
    builtIn: true,
    steps: [
      { title: "Send proposal", note: "Scope, deliverables, timeline, price" },
      { title: "Collect deposit", note: "Do not start work before this clears" },
      { title: "Sign contract", note: "Both parties, dated" },
      { title: "Collect requirements", note: "Assets, access, brand material" },
      { title: "Schedule kickoff call" },
    ],
  },
  {
    id: "wfl_builtin_invoice_chase",
    title: "Unpaid invoice follow-up",
    description:
      "A calm escalation ladder for an invoice that has gone past its due date.",
    category: "Money",
    author: "Morrow",
    createdAt: "2026-01-01T00:00:00.000Z",
    builtIn: true,
    steps: [
      { title: "Confirm the invoice was received", note: "Check it reached the right person" },
      { title: "Send a polite reminder", note: "Restate the amount and due date" },
      { title: "Follow up by phone", note: "Written follow-ups get filed and forgotten" },
      { title: "Send a formal notice", note: "Reference the payment terms in the contract" },
      { title: "Decide on next step", note: "Escalate, write off, or stop future work" },
    ],
  },
  {
    id: "wfl_builtin_contract_review",
    title: "Before you sign an employment contract",
    description:
      "The clauses people most often discover too late, in the order worth checking them.",
    category: "Employment",
    author: "Morrow",
    createdAt: "2026-01-01T00:00:00.000Z",
    builtIn: true,
    steps: [
      { title: "Check the notice period", note: "Both directions, not just yours" },
      { title: "Check the probation terms" },
      { title: "Check any non-compete or exclusivity clause" },
      { title: "Confirm salary, currency and payment date" },
      { title: "Confirm who owns work you produce" },
      { title: "Confirm the start date and reporting line" },
    ],
  },
  {
    id: "wfl_builtin_move_house",
    title: "Changing address",
    description: "The accounts that break quietly when you move and forget them.",
    category: "Admin",
    author: "Morrow",
    createdAt: "2026-01-01T00:00:00.000Z",
    builtIn: true,
    steps: [
      { title: "Update bank and card billing address" },
      { title: "Transfer or close utility accounts", note: "Take meter readings first" },
      { title: "Redirect post" },
      { title: "Update employer and tax records" },
      { title: "Update insurance policies", note: "Premiums often change with address" },
    ],
  },
];
