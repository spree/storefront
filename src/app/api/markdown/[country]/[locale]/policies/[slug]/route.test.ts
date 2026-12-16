// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getPolicy: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/policies", () => ({ cachedGetPolicy: api.getPolicy }));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));

import { GET } from "./route";

const MARKETS = {
  data: [
    {
      countries: [{ iso: "US" }],
      default_locale: "en",
      supported_locales: ["en"],
    },
  ],
};

function get(slug: string) {
  return GET(new Request("https://shop.example/"), {
    params: Promise.resolve({ country: "US", locale: "en", slug }),
  });
}

describe("GET policy Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.listMarkets.mockResolvedValue(MARKETS);
    api.getPolicy.mockResolvedValue({
      id: "pol_1",
      name: "Returns Policy",
      slug: "returns-policy",
      body: null,
      body_html: "<p>Return within 30 days.</p>",
      updated_at: "2026-11-02T10:00:00Z",
    });
  });

  it("answers with the policy's body", async () => {
    const response = await get("returns-policy");

    expect(api.getPolicy).toHaveBeenCalledWith("returns-policy", {
      country: "us",
      locale: "en",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/policies/returns-policy>; rel="canonical"',
    );
    expect(await response.text()).toContain("Return within 30 days.\n");
  });

  it("answers 404 for an unknown policy", async () => {
    api.getPolicy.mockResolvedValue(null);

    expect((await get("gone")).status).toBe(404);
  });

  it("refuses a slug that would change the API path", async () => {
    expect((await get("..")).status).toBe(404);
    expect(api.getPolicy).not.toHaveBeenCalled();
  });

  it("answers 503 when the Store API fails", async () => {
    api.getPolicy.mockRejectedValue(new Error("down"));

    expect((await get("returns-policy")).status).toBe(503);
  });
});
