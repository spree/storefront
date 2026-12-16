// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listCollections: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/collections", () => ({
  cachedListCollections: api.listCollections,
}));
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

function get(search = "") {
  return GET(new Request(`https://shop.example/api/markdown/x${search}`), {
    params: Promise.resolve({ country: "us", locale: "en" }),
  });
}

describe("GET collections index Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.listMarkets.mockResolvedValue(MARKETS);
    api.listCollections.mockResolvedValue({
      data: [
        { name: "Summer Sale", permalink: "summer-sale", description: "" },
      ],
      meta: { count: 30, pages: 2 },
    });
  });

  it("answers with the page's own request and its page of collections", async () => {
    const response = await get("?page=2");

    expect(api.listCollections.mock.calls[0]).toStrictEqual([
      { page: 2, limit: 24, sort: "position" },
      { country: "us", locale: "en" },
    ]);
    // Each page of the HTML index is its own canonical URL.
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/collections?page=2>; rel="canonical"',
    );
    const text = await response.text();
    expect(text).toContain(
      "- [Summer Sale](https://shop.example/us/en/collections/summer-sale.md)",
    );
    expect(text).toContain(
      "- [Previous page](https://shop.example/us/en/collections.md)",
    );
  });

  it("answers 503 when the collections cannot be loaded", async () => {
    api.listCollections.mockRejectedValue(new Error("down"));

    expect((await get()).status).toBe(503);
  });
});
