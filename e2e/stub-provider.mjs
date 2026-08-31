/**
 * Local stand-in for the Groq API, used only by the E2E suite.
 *
 * Morrow points at it through GROQ_BASE_URL, so the entire pipeline — route
 * handler, SSE parsing, schema validation, evidence grounding — runs exactly
 * as it does in production, but deterministically and at zero cost.
 *
 * It is not a mock of Morrow's own code. Only the provider is replaced.
 */

import { createServer } from "node:http";

const PORT = Number(process.env.STUB_PORT ?? 4010);

/** Tokens are emitted with a gap so a test can press Stop mid-stream. */
const STREAM_TOKEN_DELAY_MS = Number(process.env.STUB_TOKEN_DELAY_MS ?? 120);

const CHAT_TOKENS = [
  "You have ",
  "one payment ",
  "that needs attention: ",
  "the electricity bill ",
  "for NGN 38,400, ",
  "which is already overdue. ",
  "Everything else is scheduled for later this week.",
];

/**
 * Builds an analysis whose evidence is genuinely present in the submitted
 * text, so the grounding check passes for real rather than being bypassed.
 */
function buildAnalysis(sourceText) {
  const quote = (pattern, fallback) => {
    const match = sourceText.match(pattern);
    return match ? match[0] : fallback;
  };

  const amountQuote = quote(/NGN\s?[\d,]+(\.\d{2})?/i, null);
  const dueQuote = quote(/due[^.\n]{0,60}/i, null);

  const evidence = [];
  if (amountQuote) evidence.push({ text: amountQuote });
  if (dueQuote) evidence.push({ text: dueQuote });

  return {
    summary:
      "A payment notice. The amount and the due date are both stated in the document.",
    commitments: [
      {
        title: "Pay the electricity bill",
        description: "Settle the outstanding balance before the stated due date.",
        type: "payment",
        priority: "high",
        // Deliberately date-only, to exercise the schema's ISO normalisation.
        dueAt: "2026-09-03",
        ...(amountQuote
          ? { amount: { value: 38400, currency: "NGN" } }
          : {}),
        confidence: 0.93,
        evidence,
      },
    ],
    attentionItems: [
      {
        title: "A late fee applies after the due date",
        detail: "The balance grows if it is not settled in time.",
        severity: "medium",
        evidence: dueQuote ? [{ text: dueQuote }] : [],
      },
    ],
    questions: [],
  };
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

const server = createServer(async (request, response) => {
  if (!request.url?.endsWith("/chat/completions")) {
    response.writeHead(404).end("not found");
    return;
  }

  let body;
  try {
    body = await readBody(request);
  } catch {
    response.writeHead(400).end("bad request");
    return;
  }

  // Lets a test force a provider failure by including a marker in the text.
  const allText = JSON.stringify(body.messages ?? []);
  if (allText.includes("FORCE_PROVIDER_ERROR")) {
    response.writeHead(503, { "Content-Type": "text/plain" }).end("upstream down");
    return;
  }

  if (body.stream) {
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    let index = 0;
    let closed = false;
    request.on("close", () => {
      closed = true;
    });

    const emit = () => {
      if (closed) return;

      if (index >= CHAT_TOKENS.length) {
        response.write("data: [DONE]\n\n");
        response.end();
        return;
      }

      response.write(
        `data: ${JSON.stringify({
          choices: [{ delta: { content: CHAT_TOKENS[index] } }],
        })}\n\n`,
      );
      index += 1;
      setTimeout(emit, STREAM_TOKEN_DELAY_MS);
    };

    emit();
    return;
  }

  // Non-streaming: the analysis path.
  const userMessage = [...(body.messages ?? [])]
    .reverse()
    .find((m) => m.role === "user");

  response
    .writeHead(200, { "Content-Type": "application/json" })
    .end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify(buildAnalysis(userMessage?.content ?? "")),
            },
          },
        ],
      }),
    );
});

server.listen(PORT, "127.0.0.1", () => {
  // Playwright waits on this port before starting the app.
  console.log(`Stub AI provider listening on http://127.0.0.1:${PORT}`);
});
