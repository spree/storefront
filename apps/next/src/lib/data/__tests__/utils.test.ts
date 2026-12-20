import { notFound } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withFallback } from "@/lib/data/utils";

// The real module, so notFound() throws the error Next.js routes on.
vi.mock("next/navigation", async (importOriginal) => importOriginal());

/** What a prerender's cookies() or uncached fetch() rejects with once it ends. */
function prerenderAbort(): Error {
  return Object.assign(
    new Error(
      "During prerendering, fetch() rejects when the prerender is complete.",
    ),
    { digest: "HANGING_PROMISE_REJECTION" },
  );
}

describe("withFallback", () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("returns the function's result", async () => {
    await expect(withFallback(async () => "value", "fallback")).resolves.toBe(
      "value",
    );
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("logs an application error and returns the fallback", async () => {
    const error = new Error("Network error");

    await expect(
      withFallback(async () => {
        throw error;
      }, "fallback"),
    ).resolves.toBe("fallback");
    expect(consoleError).toHaveBeenCalledWith(error);
  });

  it("rethrows a prerender's abort without logging it", async () => {
    const abort = prerenderAbort();

    await expect(
      withFallback(async () => {
        throw abort;
      }, null),
    ).rejects.toBe(abort);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("rethrows a prerender's abort wrapped as an error's cause", async () => {
    const abort = prerenderAbort();
    const wrapped = new Error("fetch failed", { cause: abort });

    await expect(
      withFallback(async () => {
        throw wrapped;
      }, null),
    ).rejects.toBe(abort);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("lets notFound() through", async () => {
    await expect(
      withFallback(async () => notFound(), null),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK"),
    });
    expect(consoleError).not.toHaveBeenCalled();
  });
});
