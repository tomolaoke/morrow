import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMorrowChat } from "@/components/ai/use-morrow-chat";
import { makeCommitment, makeSource, renderWithWorkspace } from "../helpers/render";

/**
 * Exercises the streaming lifecycle the FE-06 brief calls for:
 * thinking -> first token -> streaming -> stop -> partial preserved -> send again.
 *
 * The provider is stubbed at the network boundary with a real ReadableStream,
 * so the SSE parsing, abort propagation and partial-preservation logic under
 * test are the production ones.
 */

/** A controllable SSE response: the test decides when each token lands. */
function makeStreamResponse() {
  let controller: ReadableStreamDefaultController<Uint8Array>;
  const encoder = new TextEncoder();
  let cancelled = false;

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      cancelled = true;
    },
  });

  return {
    response: new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    }),
    emit(token: string) {
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ type: "token", value: token })}\n\n`),
      );
    },
    /** Emits an arbitrary SSE payload, e.g. the route's in-band error frame. */
    emitFrame(payload: unknown) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
    },
    finish() {
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
    get cancelled() {
      return cancelled;
    },
  };
}

function ChatHarness() {
  const { messages, status, error, send, stop, retry, canSend } = useMorrowChat();

  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="error">{error ?? ""}</p>
      <ul>
        {messages.map((m) => (
          <li key={m.id} data-testid={`msg-${m.role}`}>
            {m.content}
            {m.stopped ? <span data-testid="stopped-flag">stopped</span> : null}
          </li>
        ))}
      </ul>
      <button type="button" disabled={!canSend} onClick={() => send("What is due today?")}>
        Send
      </button>
      <button type="button" onClick={stop}>
        Stop
      </button>
      <button type="button" onClick={retry}>
        Retry
      </button>
    </div>
  );
}

async function renderChat() {
  const commitment = makeCommitment();
  return renderWithWorkspace(<ChatHarness />, {
    sources: [makeSource()],
    commitments: [commitment],
  });
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("Morrow chat streaming", () => {
  it("shows a thinking state before the first token, then streams", async () => {
    const user = userEvent.setup();
    const stream = makeStreamResponse();
    vi.stubGlobal("fetch", vi.fn(async () => stream.response));

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));

    // Before any token arrives the UI is explicitly "thinking", not streaming.
    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("thinking"),
    );

    stream.emit("You have ");
    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("streaming"),
    );

    stream.emit("one payment due.");
    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent(
        "You have one payment due.",
      ),
    );

    stream.finish();
    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("idle"),
    );
  });

  it("stopping preserves the partial response and re-enables the input", async () => {
    const user = userEvent.setup();
    const stream = makeStreamResponse();
    vi.stubGlobal("fetch", vi.fn(async () => stream.response));

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));

    stream.emit("You have one payment");
    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent(
        "You have one payment",
      ),
    );

    await user.click(screen.getByRole("button", { name: "Stop" }));

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("idle"),
    );

    // The partial text survives, and is marked as stopped rather than
    // presented as a complete answer.
    expect(screen.getByTestId("msg-assistant")).toHaveTextContent(
      "You have one payment",
    );
    expect(screen.getByTestId("stopped-flag")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("stopping aborts the upstream request rather than letting it run on", async () => {
    const user = userEvent.setup();
    const stream = makeStreamResponse();
    vi.stubGlobal("fetch", vi.fn(async () => stream.response));

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));
    stream.emit("partial");
    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent("partial"),
    );

    await user.click(screen.getByRole("button", { name: "Stop" }));

    await waitFor(() => expect(stream.cancelled).toBe(true));
  });

  it("supports another turn after a stop", async () => {
    const user = userEvent.setup();
    const first = makeStreamResponse();
    const second = makeStreamResponse();
    const responses = [first.response, second.response];
    vi.stubGlobal("fetch", vi.fn(async () => responses.shift()!));

    await renderChat();

    await user.click(await screen.findByRole("button", { name: "Send" }));
    first.emit("first partial");
    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent("first partial"),
    );
    await user.click(screen.getByRole("button", { name: "Stop" }));
    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("idle"),
    );

    await user.click(screen.getByRole("button", { name: "Send" }));
    second.emit("second answer");
    second.finish();

    await waitFor(() => {
      const assistants = screen.getAllByTestId("msg-assistant");
      expect(assistants).toHaveLength(2);
      expect(assistants[1]).toHaveTextContent("second answer");
    });

    // Both user turns are still in the transcript.
    expect(screen.getAllByTestId("msg-user")).toHaveLength(2);
  });

  it("surfaces a mid-stream provider error while keeping the partial text", async () => {
    const user = userEvent.setup();
    const stream = makeStreamResponse();
    vi.stubGlobal("fetch", vi.fn(async () => stream.response));

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));

    stream.emit("Here is what");
    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent("Here is what"),
    );

    // Once headers are committed the route can only report failure in-band.
    stream.emitFrame({
      type: "error",
      code: "provider_unavailable",
      message: "The AI service did not respond.",
    });

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("error"),
    );
    expect(screen.getByTestId("error")).toHaveTextContent(
      "The AI service did not respond.",
    );
    // The tokens that did arrive are still shown rather than discarded.
    expect(screen.getByTestId("msg-assistant")).toHaveTextContent("Here is what");
  });

  it("reports a failed request as an error and allows a retry", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "rate_limited", message: "Too many requests." },
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("error"),
    );
    expect(screen.getByTestId("error")).toHaveTextContent("Too many requests.");

    // The question is preserved so retrying does not require retyping it.
    expect(screen.getByTestId("msg-user")).toHaveTextContent("What is due today?");

    const retryStream = makeStreamResponse();
    fetchMock.mockResolvedValueOnce(retryStream.response);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    retryStream.emit("Recovered answer");
    retryStream.finish();

    await waitFor(() =>
      expect(screen.getByTestId("msg-assistant")).toHaveTextContent(
        "Recovered answer",
      ),
    );
  });

  it("sends only a selected slice of the workspace, never the raw content", async () => {
    const user = userEvent.setup();
    const stream = makeStreamResponse();
    const fetchMock = vi.fn(async () => stream.response);
    vi.stubGlobal("fetch", fetchMock);

    await renderChat();
    await user.click(await screen.findByRole("button", { name: "Send" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      context: { intent: string; commitments: unknown[] };
    };

    expect(body.context.intent).toBe("today");
    expect(body.context.commitments.length).toBeGreaterThan(0);
    // The source's full text is never in the payload.
    expect(String(init.body)).not.toContain("Total due: NGN 38,400.00");

    stream.finish();
  });
});
