import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getClient,
  getWholesaleClient,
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
    ["storefront", getClient],
    ["wholesale", getWholesaleClient],
  ])(
    "the %s client retries a stalled read, then gives up",
    async (_name, client) => {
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
      const fetchSpy = stallingFetch();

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
