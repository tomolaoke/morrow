import { beforeEach, describe, expect, it, vi } from "vitest";
import { runOcr } from "@/lib/ocr/client";
import type { OcrConfig } from "@/lib/ocr/config";

const CONFIG: OcrConfig = {
  apiKey: "test-key",
  endpoint: "https://ocr.test/parse/image",
  requestTimeoutMs: 5_000,
};

const FILE = new File(["fake-image-bytes"], "receipt.jpg", { type: "image/jpeg" });

function mockResponse(body: unknown, status = 200) {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("runOcr", () => {
  it("returns the parsed text on success", async () => {
    mockResponse({
      IsErroredOnProcessing: false,
      ParsedResults: [{ ParsedText: "Total due: NGN 38,400.00\n" }],
    });

    const result = await runOcr(CONFIG, FILE);

    expect(result).toEqual({ ok: true, text: "Total due: NGN 38,400.00" });
  });

  it("joins text from multiple parsed results", async () => {
    mockResponse({
      IsErroredOnProcessing: false,
      ParsedResults: [{ ParsedText: "Page one" }, { ParsedText: "Page two" }],
    });

    const result = await runOcr(CONFIG, FILE);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.text).toBe("Page one\n\nPage two");
  });

  it("is a non-retryable failure when the provider reports an error", async () => {
    mockResponse({
      IsErroredOnProcessing: true,
      ErrorMessage: ["Unsupported image format"],
    });

    const result = await runOcr(CONFIG, FILE);

    expect(result).toEqual({
      ok: false,
      reason: "Unsupported image format",
      retryable: false,
    });
  });

  it("is a non-retryable failure when no text was found", async () => {
    mockResponse({ IsErroredOnProcessing: false, ParsedResults: [{ ParsedText: "   " }] });

    const result = await runOcr(CONFIG, FILE);

    expect(result).toEqual({
      ok: false,
      reason: "No readable text was found in that image.",
      retryable: false,
    });
  });

  it("is a retryable failure on a 5xx response", async () => {
    mockResponse({}, 503);

    const result = await runOcr(CONFIG, FILE);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.retryable).toBe(true);
  });

  it("is a retryable failure on a 429 response", async () => {
    mockResponse({}, 429);

    const result = await runOcr(CONFIG, FILE);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.retryable).toBe(true);
  });

  it("is a non-retryable failure on a 4xx response other than 429", async () => {
    mockResponse({}, 400);

    const result = await runOcr(CONFIG, FILE);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.retryable).toBe(false);
  });

  it("is a retryable failure when the network request itself fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const result = await runOcr(CONFIG, FILE);

    expect(result).toEqual({
      ok: false,
      reason: "Could not reach the OCR provider.",
      retryable: true,
    });
  });
});
