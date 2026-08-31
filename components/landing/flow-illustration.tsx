/**
 * Hero illustration: the product thesis, drawn rather than stated.
 *
 * Scattered information (a bill, a message, a contract, a receipt) converges
 * on Morrow, which resolves it into a commitment with a deadline, which
 * becomes a completed action. This is the same INFORMATION -> UNDERSTANDING
 * -> COMMITMENTS -> ACTIONS -> COMPLETION loop the rest of the product is
 * built around — the landing page shows it before a single word explains it.
 *
 * Plain inline SVG: no image assets, no chart library, nothing to load.
 * Colors reference the same CSS custom properties as the rest of the app, so
 * it repaints correctly under both themes automatically.
 */
export function FlowIllustration() {
  return (
    <svg
      viewBox="0 0 720 520"
      className="h-auto w-full"
      role="img"
      aria-label="Four scattered documents — a bill, a message, a contract and a receipt — converge into Morrow, which resolves them into a commitment with a deadline, shown as a completed action."
    >
      <defs>
        <pattern id="morrow-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="1.2" fill="currentColor" className="text-line" />
        </pattern>
      </defs>

      <rect width="720" height="520" fill="url(#morrow-dots)" opacity="0.55" />

      {/* Connectors — drawn first so nodes sit cleanly on top. */}
      <g stroke="currentColor" className="text-line-strong" strokeWidth="1.4" fill="none">
        <path d="M120 90 L 330 220" />
        <path d="M600 90 L 390 220" />
        <path d="M120 300 L 330 250" />
        <path d="M600 320 L 390 250" />
        <path d="M360 260 L 360 330" strokeDasharray="3 5" />
        <path d="M360 400 L 360 440" />
      </g>

      {/* Source nodes */}
      <SourceNode x={30} y={50} label="Electricity bill" icon="bill" />
      <SourceNode x={510} y={50} label="Employer email" icon="message" />
      <SourceNode x={30} y={270} label="Lease contract" icon="contract" />
      <SourceNode x={510} y={280} label="Invoice receipt" icon="receipt" />

      {/* Morrow core */}
      <g transform="translate(300, 190)">
        <circle
          cx="60"
          cy="60"
          r="58"
          className="fill-accent-wash"
          stroke="currentColor"
          style={{ color: "var(--color-accent)" }}
          strokeWidth="1.5"
        />
        <path
          d="M28 78c0-24 8-42 16-42s10 15 16 15 8-15 16-15 16 18 16 42"
          stroke="var(--color-accent)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="60" cy="26" r="4.5" fill="var(--color-accent)" />
        <text
          x="60"
          y="118"
          textAnchor="middle"
          className="fill-ink"
          style={{ font: "600 13px var(--font-sans)" }}
        >
          Morrow
        </text>
      </g>

      {/* Resolution: commitment + deadline */}
      <g transform="translate(230, 330)">
        <rect
          width="260"
          height="70"
          rx="12"
          className="fill-card"
          stroke="currentColor"
          style={{ color: "var(--color-line-strong)" }}
        />
        <circle cx="24" cy="24" r="5" fill="var(--color-danger)" />
        <text x="40" y="28" className="fill-ink" style={{ font: "600 13px var(--font-sans)" }}>
          Pay electricity bill
        </text>
        <text
          x="40"
          y="48"
          className="fill-ink-muted"
          style={{ font: "500 11px var(--font-sans)" }}
        >
          Due tomorrow · $128
        </text>
      </g>

      {/* Completion */}
      <g transform="translate(300, 450)">
        <rect
          x="0"
          y="0"
          width="120"
          height="36"
          rx="18"
          className="fill-success-wash"
          stroke="var(--color-success)"
          strokeWidth="1.2"
        />
        <path
          d="M18 18l6 6 12-12"
          stroke="var(--color-success)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <text
          x="46"
          y="22"
          className="fill-ink"
          style={{ font: "600 12px var(--font-sans)" }}
        >
          Done
        </text>
      </g>
    </svg>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  bill: (
    <path
      d="M-8-11h16v22h-16zM-4-6h8M-4-1h8M-4 4h5"
      stroke="var(--color-ink-soft)"
      strokeWidth="1.4"
      strokeLinecap="round"
      fill="none"
    />
  ),
  message: (
    <path
      d="M-10-7h20v14h-20zM-10-7l10 8 10-8"
      stroke="var(--color-ink-soft)"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  ),
  contract: (
    <path
      d="M-8-11h11l5 5v17h-16zM3-11v5h5M-4 0h8M-4 5h8"
      stroke="var(--color-ink-soft)"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  ),
  receipt: (
    <path
      d="M-7-11h14v22l-3-2-3 2-3-2-3 2-2-2zM-3-5h6M-3 0h6M-3 5h4"
      stroke="var(--color-ink-soft)"
      strokeWidth="1.4"
      strokeLinecap="round"
      fill="none"
    />
  ),
};

function SourceNode({
  x,
  y,
  label,
  icon,
}: {
  x: number;
  y: number;
  label: string;
  icon: keyof typeof ICONS;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        width="130"
        height="60"
        rx="10"
        className="fill-card"
        stroke="currentColor"
        style={{ color: "var(--color-line-strong)" }}
      />
      <g transform="translate(24, 30)">{ICONS[icon]}</g>
      <text
        x="46"
        y="34"
        className="fill-ink-soft"
        style={{ font: "500 11px var(--font-sans)" }}
      >
        {label}
      </text>
    </g>
  );
}
