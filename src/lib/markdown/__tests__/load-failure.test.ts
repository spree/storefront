// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ isMissing: vi.fn() }));

vi.mock("@/lib/spree/missing-resource", () => ({
  isMissingStorefrontResource: api.isMissing,
}));
// response.ts reads the Markets for its other export; not used here.
vi.mock("@/lib/data/markets", () => ({ getStorefrontMarkets: vi.fn() }));

import { markdownLoadFailure } from "@/lib/markdown/load-failure";

const market = { country: "us", locale: "en" } as const;

/** How an error thrown inside "use cache" reaches the caller. */
function rebuiltError(): Error {
  return Object.assign(new Error("Category not found"), { name: "SpreeError" });
}

describe("markdownLoadFailure", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("answers 404 when the uncached check finds the record missing", async () => {
    api.isMissing.mockResolvedValue(true);

    const response = await markdownLoadFailure(
      rebuiltError(),
      "category",
      ["c", "men", "a b"],
      market,
    );

    expect(api.isMissing).toHaveBeenCalledWith(
      "/c/men/a%20b",
      { country: "US", locale: "en" },
      { fresh: true },
    );
    expect(response.status).toBe(404);
  });

  it("answers 503 when the record exists, so the failure was something else", async () => {
    api.isMissing.mockResolvedValue(false);

    const response = await markdownLoadFailure(
      rebuiltError(),
      "category",
      ["c", "men"],
      market,
    );

    expect(response.status).toBe(503);
  });

  it("answers 503 when the check itself fails", async () => {
    api.isMissing.mockRejectedValue(new Error("down"));

    const response = await markdownLoadFailure(
      rebuiltError(),
      "category",
      ["c", "men"],
      market,
    );

    expect(response.status).toBe(503);
  });

  it("trusts a SpreeError that still has its status, without asking again", async () => {
    const response = await markdownLoadFailure(
      new SpreeError({ error: { code: "record_not_found", message: "" } }, 404),
      "category",
      ["c", "men"],
      market,
    );

    expect(api.isMissing).not.toHaveBeenCalled();
    expect(response.status).toBe(404);
  });
});
