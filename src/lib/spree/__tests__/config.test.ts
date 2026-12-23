import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getClient,
  getWholesaleClient,
  isDemoStore,
  resetClient,
  STORE_API_READ_TIMEOUT_MS,
  storeApiFetch,
} from "@/lib/spree/config";

/** A Store API that never answers: each request settles only when aborted. */
function stallingFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      }),
  );
}

/**
 * A Store API that sends its headers and then stalls on the body: the body
 * errors only when the request is aborted.
 */
function stallingBodyFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(
    async (_input, init) =>
      new Response(
        new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener("abort", () =>
              controller.error(init.signal?.reason),
            );
          },
        }),
        { status: 200 },
      ),
  );
}

describe("storeApiFetch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cancels a stalled read at the timeout", async () => {
    const deadline = new AbortController();
    const timeoutSpy = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(deadline.signal);
    stallingFetch();

    const request = storeApiFetch("https://api.example/products", {
      method: "GET",
    });
    deadline.abort(new DOMException("timed out", "TimeoutError"));

    await expect(request).rejects.toMatchObject({ name: "TimeoutError" });
    expect(timeoutSpy).toHaveBeenCalledWith(STORE_API_READ_TIMEOUT_MS);
  });

  it("treats a request with no method as a read", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}"));

    await storeApiFetch("https://api.example/products");

    expect(fetchSpy.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("still honours the caller's own signal", async () => {
    stallingFetch();
    const caller = new AbortController();

    const request = storeApiFetch("https://api.example/products", {
      method: "GET",
      signal: caller.signal,
    });
    caller.abort(new DOMException("cancelled", "AbortError"));

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  it("honours the signal of a Request passed as input", async () => {
    stallingFetch();
    const caller = new AbortController();

    const request = storeApiFetch(
      new Request("https://api.example/products", { signal: caller.signal }),
    );
    caller.abort(new DOMException("cancelled", "AbortError"));

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  it("drops a Request's signal when init passes signal: null", async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    const anySpy = vi.spyOn(AbortSignal, "any");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}"));
    const caller = new AbortController();

    await storeApiFetch(
      new Request("https://api.example/products", { signal: caller.signal }),
      { signal: null },
    );

    expect(anySpy).not.toHaveBeenCalled();
    expect(fetchSpy.mock.calls[0][1]?.signal).toBe(deadline.signal);
  });

  it("cancels a read whose body stalls after the headers", async () => {
    const deadline = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    stallingBodyFetch();

    const request = storeApiFetch("https://api.example/products");
    deadline.abort(new DOMException("timed out", "TimeoutError"));

    await expect(request).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("passes the status, headers and body of a read through", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response('{"data":[]}', {
        status: 404,
        statusText: "Not Found",
        headers: { "x-request-id": "req_1" },
      }),
    );

    const response = await storeApiFetch("https://api.example/products/x");

    expect(response.status).toBe(404);
    expect(response.ok).toBe(false);
    expect(response.statusText).toBe("Not Found");
    expect(response.headers.get("x-request-id")).toBe("req_1");
    await expect(response.json()).resolves.toEqual({ data: [] });
  });

  it("passes a bodiless read through", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 204 }),
    );

    const response = await storeApiFetch("https://api.example/products", {
      method: "HEAD",
    });

    expect(response.status).toBe(204);
    expect(response.body).toBeNull();
  });

  it.each(["POST", "PATCH", "DELETE"])(
    "leaves a %s to run to completion",
    async (method) => {
      const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValue(new Response("{}"));
      const init = { method, body: "{}" };

      await storeApiFetch("https://api.example/carts/cart_1/complete", init);

      expect(timeoutSpy).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://api.example/carts/cart_1/complete",
        init,
      );
    },
  );
});

describe("shared clients", () => {
  beforeEach(() => {
    resetClient();
    vi.stubEnv("SPREE_API_URL", "https://api.example");
    vi.stubEnv("SPREE_PUBLISHABLE_KEY", "pk_test");
    vi.stubEnv("SPREE_WHOLESALE_CHANNEL", "wholesale");
  });

  afterEach(() => {
    resetClient();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ["storefront", getClient, "headers", stallingFetch],
    ["wholesale", getWholesaleClient, "headers", stallingFetch],
    ["storefront", getClient, "body", stallingBodyFetch],
    ["wholesale", getWholesaleClient, "body", stallingBodyFetch],
  ] as const)(
    "the %s client retries a read stalled before its %s, then gives up",
    async (_name, client, _stage, stall) => {
      vi.useFakeTimers();
      // Node's AbortSignal.timeout runs outside the fake clock; rebuild it on
      // setTimeout so the test can step past each attempt's deadline.
      vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
        const controller = new AbortController();
        setTimeout(
          () => controller.abort(new DOMException("timed out", "TimeoutError")),
          ms,
        );
        return controller.signal;
      });
      const fetchSpy = stall();

      const request = client().products.list({ limit: 1 });
      const settled = expect(request).rejects.toMatchObject({
        name: "TimeoutError",
      });
      await vi.runAllTimersAsync();
      await settled;

      // The SDK's default: one attempt plus two retries.
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    },
  );
});

describe("isDemoStore", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [undefined, false],
    ["", false],
    ["false", false],
    ["true", true],
    [" TRUE ", true],
  ])("reads SPREE_DEMO_STORE=%s as %s", (value, expected) => {
    vi.stubEnv("SPREE_DEMO_STORE", value);
    expect(isDemoStore()).toBe(expected);
  });
});
