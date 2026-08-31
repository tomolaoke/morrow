import Link from "next/link";
import {
  ArrowList,
  BentoCard,
  ChipRow,
  Donut,
  Spectrum,
} from "@/components/landing/bento";
import { ProductPreview } from "@/components/landing/product-preview";
import { Wordmark } from "@/components/ui/logo";

/**
 * Landing.
 *
 * A bento composition on a fixed dark canvas: one big claim, then the product
 * broken into cards a reader can take in any order. `data-theme="dark"` is
 * pinned here on purpose — the pastel cards need a near-black page to sit on,
 * and the workspace behind this page stays fully themeable regardless.
 *
 * Entirely a server component. Nothing on this page needs client JavaScript,
 * so the first paint costs nothing but HTML and CSS.
 */
export default function LandingPage() {
  return (
    <div
      data-theme="dark"
      className="min-h-dvh bg-bento-bg px-5 py-6 text-white sm:px-8"
    >
      <div className="mx-auto w-full max-w-[1100px] space-y-10 pb-12">
        <header className="flex h-14 items-center justify-between">
          <Wordmark />
          <Link
            href="/today"
            className="inline-flex min-h-10 items-center rounded-full bg-white px-5 text-[13px] font-bold text-bento-ink transition-opacity hover:opacity-90"
          >
            Open Morrow
          </Link>
        </header>

        <main>
        {/* ---- Hero ------------------------------------------------------- */}
        <section className="max-w-3xl space-y-4 pt-6">
          <p className="text-xs font-light tracking-wide text-white/50">
            Before anything else, here is the problem
          </p>
          <h1 className="text-5xl font-normal tracking-tight text-balance md:text-6xl">
            Turn information into action.
          </h1>
          <p className="pt-2 text-xl leading-relaxed font-light text-white/70 md:text-2xl">
            Information arrives from everywhere —{" "}
            <span className="font-bold text-white">
              bills, contracts, notices, receipts
            </span>
            . Morrow reads them and extracts{" "}
            <span className="font-bold text-white">
              what you actually have to do
            </span>
            , with the quote from your document that proves it.
          </p>

          <div className="flex flex-col gap-3 pt-6 sm:flex-row">
            <Link
              href="/today"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-bento-lime px-7 text-[15px] font-bold text-bento-ink transition-opacity hover:opacity-90"
            >
              Start with Morrow
            </Link>
            <Link
              href="/inbox"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/20 px-7 text-[15px] font-medium text-white transition-colors hover:bg-white/10"
            >
              See how it works
            </Link>
          </div>

          <p className="pt-2 text-sm text-white/55">
            No account needed. Your workspace stays in your browser.
          </p>
        </section>

        {/* ---- Top row: the product, a principle, a real extraction -------- */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          <div className="relative min-h-[360px] overflow-hidden rounded-3xl bg-white/[0.04] p-5 md:col-span-6">
            <div className="absolute top-4 left-4 z-10 rounded-2xl bg-white/85 p-2.5 text-bento-ink backdrop-blur-md">
              <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
                <path
                  d="M2 3.5h12M2 8h8M2 12.5h5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="flex h-full items-center pt-10">
              <ProductPreview />
            </div>
          </div>

          <div className="flex flex-col gap-5 md:col-span-6">
            {/* A product principle, not a customer testimonial — Morrow has
                no users to quote yet and inventing one would be a lie. */}
            <div className="flex items-center gap-4 rounded-3xl bg-bento-lime p-6 text-bento-ink">
              <span className="shrink-0 rounded-2xl bg-bento-ink p-3 text-white">
                <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
                  <path
                    d="M6.5 4.5c-2 .8-3.2 2.4-3.2 4.3 0 1.6 1 2.7 2.4 2.7 1.3 0 2.2-.9 2.2-2.1 0-1.2-.8-2-1.9-2-.2 0-.4 0-.5.1.3-1 1.1-1.8 2.1-2.2l-1.1-.8Zm5.6 0c-2 .8-3.2 2.4-3.2 4.3 0 1.6 1 2.7 2.4 2.7 1.3 0 2.2-.9 2.2-2.1 0-1.2-.8-2-1.9-2-.2 0-.4 0-.5.1.3-1 1.1-1.8 2.1-2.2l-1.1-.8Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              <p className="text-xl leading-snug font-medium">
                Morrow never invents a deadline.
              </p>
            </div>

            {/* Real output from the demo workspace that ships in the app —
                this exact commitment and quote are in the seeded data. */}
            <div className="flex flex-1 flex-col justify-between rounded-3xl bg-white p-6 text-bento-ink">
              <div>
                <span className="inline-flex rounded-full bg-bento-lavender px-3 py-1 text-[11px] font-semibold">
                  What Morrow extracted
                </span>
                <h2 className="mt-4 text-xl leading-tight font-bold">
                  Pay the electricity bill
                </h2>
                <dl className="mt-3 space-y-1 text-xs font-medium text-bento-ink/75">
                  <div className="flex gap-1.5">
                    <dt className="font-bold text-bento-ink">Amount:</dt>
                    <dd className="font-mono">NGN 38,400.00</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="font-bold text-bento-ink">Due:</dt>
                    <dd>3 September</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="font-bold text-bento-ink">From:</dt>
                    <dd>Electricity statement (PDF)</dd>
                  </div>
                </dl>
              </div>

              <figure className="mt-5">
                <blockquote className="border-l-2 border-bento-ink/25 pl-3 text-xs leading-relaxed text-bento-ink/75">
                  &ldquo;Payment is due no later than 3 September. A late fee
                  applies afterwards.&rdquo;
                </blockquote>
                <figcaption className="mt-2 text-[11px] font-medium text-bento-ink/70">
                  The sentence Morrow took it from — shown on every action.
                </figcaption>
              </figure>
            </div>
          </div>
        </div>

        {/* ---- Bento: how it behaves -------------------------------------- */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          <div className="flex flex-col gap-5 md:col-span-4">
            <BentoCard label="Where Morrow sits" tone="lavender">
              <div className="space-y-3 pt-1">
                <Spectrum from="Guesses" to="Evidence" position={94} />
                <Spectrum from="Chat window" to="Workspace" position={82} />
                <Spectrum from="Someone's cloud" to="Your browser" position={90} />
              </div>
              <p className="text-[11px] leading-relaxed font-medium text-bento-ink/60">
                Design positions, not measured scores.
              </p>
            </BentoCard>

            <BentoCard label="What you get" tone="mint" className="flex-1">
              <ArrowList
                items={[
                  "Deadlines you would have missed",
                  "Amounts, in the document's own currency",
                  "The quote that proves each one",
                ]}
              />
            </BentoCard>
          </div>

          <div className="flex flex-col gap-5 md:col-span-4">
            <BentoCard label="What Morrow does" tone="lime">
              <ArrowList
                items={[
                  "Reads bills, contracts and notices",
                  "Extracts commitments with real dates",
                  "Answers questions about your workspace",
                ]}
              />
            </BentoCard>

            <BentoCard tone="white" className="flex-1 justify-center">
              <Donut
                value={100}
                caption="Of your workspace lives in this browser. Only text you choose to analyze leaves it — and none of it is kept."
              />
            </BentoCard>
          </div>

          <div className="flex flex-col gap-5 md:col-span-4">
            <BentoCard label="Ask Morrow" tone="sage" className="flex-1">
              <div className="space-y-2.5">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-bento-ink px-3.5 py-2 text-[12.5px] font-medium text-white">
                  What do I owe this week?
                </p>
                <p className="w-fit max-w-[92%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[12.5px] leading-relaxed">
                  One payment needs attention: the electricity bill for NGN
                  38,400, already overdue.
                </p>
              </div>
              <p className="text-[11px] leading-relaxed font-medium text-bento-ink/65">
                Answers stream token by token from your own workspace, can be
                stopped mid-sentence, and never claim to have changed anything.
              </p>
            </BentoCard>

            <BentoCard label="Formats it reads" tone="lavender">
              <ChipRow
                items={[
                  "PDF",
                  "DOCX",
                  "XLSX",
                  "CSV",
                  "TXT",
                  "MD",
                  "JSON",
                  "XML",
                  "HTML",
                ]}
              />
              <p className="text-[11px] leading-relaxed font-medium text-bento-ink/60">
                Anything else is still saved — Morrow says plainly when it
                cannot read a file yet, rather than pretending it did.
              </p>
            </BentoCard>
          </div>
        </div>

        {/* ---- The loop, in words ----------------------------------------- */}
        <div className="border-t border-white/10 pt-10">
          <ol className="grid gap-8 sm:grid-cols-3">
            {[
              {
                step: "You give Morrow something",
                detail:
                  "A bill, a contract, an email, a receipt. Paste it or upload almost any document, spreadsheet or PDF.",
              },
              {
                step: "Morrow reads it",
                detail:
                  "It extracts what you have to do, pay, decide or attend — with the deadline, the amount, and the quote behind each one.",
              },
              {
                step: "You act",
                detail:
                  "Everything lands in one workspace, grouped by when it needs you. Complete it, snooze it, or just ask about it.",
              },
            ].map((item, index) => (
              <li key={item.step} className="flex gap-4 sm:flex-col sm:gap-3">
                <span className="mt-0.5 shrink-0 font-mono text-sm text-white/60 tabular-nums sm:mt-0">
                  0{index + 1}
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-white">
                    {item.step}
                  </h2>
                  <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-white/55">
                    {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        </main>

        <footer className="border-t border-white/10 pt-6">
          <p className="max-w-3xl text-xs leading-relaxed text-white/55">
            Morrow analyzes your text using a large language model, so it can be
            wrong. Every extracted action shows the quote it came from, so you
            can check it. Treat it as a careful reader, not as legal or
            financial advice.
          </p>
        </footer>
      </div>
    </div>
  );
}
