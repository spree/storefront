// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MCP_MAX_BODY_BYTES, MCP_TIMEOUT_MS } from "@/lib/mcp/forward";

const API_URL = "https://api.internal.example";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  getConfig: () => ({ baseUrl: API_URL, publishableKey: "pk_storefront" }),
}));

import { DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT } from "./route";

const fetchMock = vi.fn<typeof fetch>();

function mcpRequest(
  body: BodyInit | null,
  headers: Record<string, string> = {},
): Request {
  const req = new Request("https://shop.example/mcp", {
    method: "POST",
    body,
    headers,
    // @ts-expect-error Node's fetch needs it for a streamed body.
    duplex: "half",
  });
  request.headers = req.headers;
  return req;
}

function sentRequest(): { url: string; init: RequestInit; headers: Headers } {
  const [url, init = {}] = fetchMock.mock.calls[0];
  return { url: String(url), init, headers: new Headers(init.headers) };
}

const initialize = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
});

describe("POST /mcp", () => {
  beforeEach(() => {
    fetchMock.mockResolvedValue(
      new Response('{"jsonrpc":"2.0","id":1,"result":{}}', {
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("sends the call to the Store API with the storefront's key and the caller's address", async () => {
    await POST(
      mcpRequest(initialize, {
        "Content-Type": "application/json",
        "X-Forwarded-For": "203.0.113.7",
      }),
    );

    const { url, init, headers } = sentRequest();
    expect(url).toBe(`${API_URL}/api/v3/store/mcp`);
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(headers.get("X-Spree-Api-Key")).toBe("pk_storefront");
    expect(headers.get("X-Spree-Buyer-IP")).toBe("203.0.113.7");
    expect(headers.has("X-Spree-Channel")).toBe(false);
  });

  it("drops the key, address, channel, cookies and unlisted headers an agent sends", async () => {
    await POST(
      mcpRequest(initialize, {
        "X-Spree-Api-Key": "pk_forged",
        "X-Spree-Buyer-IP": "198.51.100.1",
        "X-Spree-Channel": "wholesale",
        Cookie: "_spree_jwt=secret",
        "X-Custom": "1",
        Host: "api.internal.example",
      }),
    );

    const { headers } = sentRequest();
    expect(headers.get("X-Spree-Api-Key")).toBe("pk_storefront");
    expect(headers.has("X-Spree-Buyer-IP")).toBe(false);
    expect(headers.has("X-Spree-Channel")).toBe(false);
    expect(headers.has("Cookie")).toBe(false);
    expect(headers.has("X-Custom")).toBe(false);
    expect(headers.has("Host")).toBe(false);
  });

  it("passes the agent's user agent, protocol, signature and authorization headers unchanged", async () => {
    const agentHeaders = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "User-Agent": "ShoppingAgent/2.1 (+https://agent.example)",
      "MCP-Protocol-Version": "2025-06-18",
      Signature: "sig1=:MEUCIQDkjN8=:",
      "Signature-Agent": '"https://agent.example"',
      "Idempotency-Key": "8e03978e-40d5-43e8-bc93-6894a57f9324",
      "Signature-Input": 'sig1=("@method" "@target-uri");created=1700000000',
      "Content-Digest":
        "sha-256=:X48E9qOokqqrvdts8nOJRJN3OWDUoyWxBf7kbu9DBPE=:",
      "UCP-Agent": 'profile="https://agent.example/.well-known/ucp"',
      Authorization: "Bearer grant_abc",
    };
    await POST(mcpRequest(initialize, agentHeaders));

    const { headers } = sentRequest();
    for (const [name, value] of Object.entries(agentHeaders)) {
      expect(headers.get(name)).toBe(value);
    }
  });

  it("sends the body's exact bytes", async () => {
    // Odd spacing, key order, escapes and a byte that is not valid UTF-8: a
    // parse and re-serialise would change every one of them.
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('{ "b":1,\n"a" : "\\u00e9"  , "c":"'),
      0xff,
      ...new TextEncoder().encode('"}'),
    ]);
    await POST(mcpRequest(bytes));

    expect(sentRequest().init.body).toEqual(bytes);
  });

  it("passes back a 401 with its WWW-Authenticate header, and no other API header", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"error":"unauthorized"}', {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "WWW-Authenticate": 'Bearer resource_metadata="https://shop.example"',
          "Set-Cookie": "_session=1",
          "X-Runtime": "0.01",
        },
      }),
    );

    const response = await POST(mcpRequest(initialize));

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe(
      'Bearer resource_metadata="https://shop.example"',
    );
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(response.headers.has("X-Runtime")).toBe(false);
    expect(await response.text()).toBe('{"error":"unauthorized"}');
  });

  it("passes back a 429 with Retry-After and the rate limit headers", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"error":{"code":"rate_limit_exceeded"}}', {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "60",
          "X-RateLimit-Limit": "100",
          "X-RateLimit-Remaining": "0",
          "X-Request-Id": "abc",
        },
      }),
    );

    const response = await POST(mcpRequest(initialize));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-RateLimit-Limit")).toBe("100");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(response.headers.has("X-Request-Id")).toBe(false);
  });

  it.each([
    [
      403,
      '{"error":{"code":"access_denied","message":"Make the key server-side."}}',
    ],
    [
      401,
      '{"error":{"code":"invalid_token","message":"The key was revoked."}}',
    ],
  ])(
    "answers 502 itself when the API refuses the storefront's key with %i",
    async (status, body) => {
      fetchMock.mockResolvedValue(
        new Response(body, {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      );

      const response = await POST(mcpRequest(initialize));

      expect(response.status).toBe(502);
      expect(response.headers.has("WWW-Authenticate")).toBe(false);
      const text = await response.text();
      expect(text).not.toContain("server-side");
      expect(text).not.toContain("revoked");
    },
  );

  it("passes back a 202 with no body for a notification", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 202 }));

    const response = await POST(
      mcpRequest('{"jsonrpc":"2.0","method":"notifications/initialized"}'),
    );

    expect(response.status).toBe(202);
    expect(response.body).toBeNull();
  });

  it("refuses a body over the limit by its stated length, without calling the API", async () => {
    const response = await POST(
      mcpRequest("{}", { "Content-Length": String(MCP_MAX_BODY_BYTES + 1) }),
    );

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a streamed body that grows past the limit", async () => {
    const chunk = new Uint8Array(MCP_MAX_BODY_BYTES / 2);
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(chunk);
      },
    });

    const response = await POST(mcpRequest(stream));

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly the limit", async () => {
    await POST(mcpRequest(new Uint8Array(MCP_MAX_BODY_BYTES)));

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("answers 504 when the API does not answer in time", async () => {
    const timeout = new AbortController();
    const timeoutSpy = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(timeout.signal);
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );

    const pending = POST(mcpRequest(initialize));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    timeout.abort(new DOMException("timed out", "TimeoutError"));
    const response = await pending;

    expect(timeoutSpy).toHaveBeenCalledWith(MCP_TIMEOUT_MS);
    expect(response.status).toBe(504);
    expect(await response.text()).not.toContain(API_URL);
  });

  it("answers 504 without calling the API when the body stalls past the time limit", async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    let pulled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled) return new Promise(() => {});
        pulled = true;
        controller.enqueue(new TextEncoder().encode('{"jsonrpc":'));
      },
    });

    const pending = POST(mcpRequest(stream));
    await vi.waitFor(() => expect(pulled).toBe(true));
    timeout.abort(new DOMException("timed out", "TimeoutError"));
    const response = await pending;

    expect(response.status).toBe(504);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 without naming the API's address when it cannot be reached", async () => {
    fetchMock.mockRejectedValue(
      new TypeError(`fetch failed: connect ECONNREFUSED ${API_URL}`),
    );

    const response = await POST(mcpRequest(initialize));

    expect(response.status).toBe(502);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    const text = await response.text();
    expect(text).not.toContain("api.internal");
    expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain(
      "api.internal",
    );
  });
});

describe("other methods on /mcp", () => {
  it.each(Object.entries({ GET, HEAD, PUT, PATCH, DELETE, OPTIONS }))(
    "%s answers 405 with Allow: POST",
    async (_method, handler) => {
      const response = await handler();

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
    },
  );
});
