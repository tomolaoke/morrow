import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeSource, extractJsonObject } from "@/lib/ai/analyze";
import { AiError } from "@/lib/ai/groq";
import type { AiConfig } from "@/lib/ai/config";

const CONFIG: AiConfig = {
  apiKey: "test-key",
  model: "test-model",
  baseUrl: "https://provider.test/v1",
  analysisTemperature: 0.1,
  chatTemperature: 0.4,
  maxAnalysisTokens: 1024,
  maxChatTokens: 512,
  requestTimeoutMs: 5_000,
};

const SOURCE = `IKEJA ELECTRIC
Total due: NGN 38,400.00
Payment is due no later than 3 September 2026.`;

const GOOD_RESPONSE = {
  summary: "An electricity bill for NGN 38,400 due on 3 September 2026.",
  commitments: [
    {
      title: "Pay electricity bill",
      type: "payment",
      priority: "high",
      dueAt: "2026-09-03",
      amount: { value: 38400, currency: "NGN" },
      confidence: 0.95,
      evidence: [{ text: "Total due: NGN 38,400.00" }],
    },
  ],
  attentionItems: [],
  questions: [],
};

/** Queues provider responses so a test can script a failure then a repair. */
function mockProvider(bodies: string[]) {
  const fetchMock = vi.fn(async () => {
    const content = bodies.shift();
    if (content === undefined) throw new Error("provider called too many times");
    return new Response(
      JSON.stringify({ choices: [{ message: { content } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("extractJsonObject", () => {
  it("parses a plain JSON object", () => {
    expect(extractJsonObject('{"a":1}')).toEqual({ a: 1 });
  });

  it("strips markdown fences the model added despite JSON mode", () => {
    expect(extractJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("recovers an object wrapped in commentary", () => {
    expect(extractJsonObject('Here you go:\n{"a":1}\nHope that helps!')).toEqual({
      a: 1,
    });
  });

  it("returns null when there is no object at all", () => {
    expect(extractJsonObject("I could not do that.")).toBeNull();
  });
});

describe("analyzeSource", () => {
  it("returns a validated result for a well-formed response", async () => {
    mockProvider([JSON.stringify(GOOD_RESPONSE)]);

    const outcome = await analyzeSource({
      title: "Electricity bill",
      content: SOURCE,
      config: CONFIG,
    });

    expect(outcome.result.commitments).toHaveLength(1);
    expect(outcome.result.commitments[0].title).toBe("Pay electricity bill");
    expect(outcome.model).toBe("test-model");
    expect(outcome.repaired).toBe(false);
  });

  it("sends the API key as a bearer token and never in the body", async () => {
    const fetchMock = mockProvider([JSON.stringify(GOOD_RESPONSE)]);

    await analyzeSource({ title: "t", content: SOURCE, config: CONFIG });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-key",
    );
    expect(String(init.body)).not.toContain("test-key");
  });

  it("drops evidence that does not appear in the source", async () => {
    mockProvider([
      JSON.stringify({
        ...GOOD_RESPONSE,
        commitments: [
          {
            ...GOOD_RESPONSE.commitments[0],
            evidence: [
              { text: "Total due: NGN 38,400.00" },
              { text: "Your supply has already been disconnected" },
            ],
          },
        ],
      }),
    ]);

    const outcome = await analyzeSource({
      title: "Electricity bill",
      content: SOURCE,
      config: CONFIG,
    });

    expect(outcome.droppedEvidence).toBe(1);
    expect(outcome.result.commitments[0].evidence).toHaveLength(1);
  });

  it("repairs an invalid first response and succeeds on the retry", async () => {
    const fetchMock = mockProvider([
      JSON.stringify({ summary: "x", commitments: [{ title: "no type" }] }),
      JSON.stringify(GOOD_RESPONSE),
    ]);

    const outcome = await analyzeSource({
      title: "Electricity bill",
      content: SOURCE,
      config: CONFIG,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(outcome.repaired).toBe(true);
    expect(outcome.result.commitments).toHaveLength(1);
  });

  it("feeds the validation error back into the repair attempt", async () => {
    const fetchMock = mockProvider([
      JSON.stringify({ summary: "x", commitments: [{ title: "no type" }] }),
      JSON.stringify(GOOD_RESPONSE),
    ]);

    await analyzeSource({ title: "t", content: SOURCE, config: CONFIG });

    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const repair = body.messages[body.messages.length - 1];
    expect(repair.role).toBe("user");
    expect(repair.content).toContain("could not be parsed");
  });

  it("throws invalid_structure after the repair also fails", async () => {
    mockProvider(["not json at all", "still not json"]);

    await expect(
      analyzeSource({ title: "t", content: SOURCE, config: CONFIG }),
    ).rejects.toMatchObject({ code: "invalid_structure" });
  });

  it("maps a 401 to missing_api_key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("unauthorized", { status: 401 })),
    );

    await expect(
      analyzeSource({ title: "t", content: SOURCE, config: CONFIG }),
    ).rejects.toMatchObject({ code: "missing_api_key" });
  });

  it("maps a 429 to rate_limited", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("slow down", { status: 429 })),
    );

    await expect(
      analyzeSource({ title: "t", content: SOURCE, config: CONFIG }),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("maps a transport failure to a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const error = await analyzeSource({
      title: "t",
      content: SOURCE,
      config: CONFIG,
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AiError);
    expect((error as AiError).code).toBe("network");
  });

  it("treats an empty completion as empty_result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), {
            status: 200,
          }),
      ),
    );

    await expect(
      analyzeSource({ title: "t", content: SOURCE, config: CONFIG }),
    ).rejects.toMatchObject({ code: "empty_result" });
  });

  it("passes the current date so relative deadlines resolve deterministically", async () => {
    const fetchMock = mockProvider([JSON.stringify(GOOD_RESPONSE)]);

    await analyzeSource({
      title: "t",
      content: SOURCE,
      config: CONFIG,
      now: new Date("2026-08-29T00:00:00Z"),
    });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).toContain("2026-08-29");
  });
});
