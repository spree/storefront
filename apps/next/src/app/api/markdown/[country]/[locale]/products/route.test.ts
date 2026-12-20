// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listProducts: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/products", () => ({
  cachedListProducts: api.listProducts,
}));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));

import { PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
import { DEFAULT_SURFACE } from "@/lib/spree";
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

function get(search = "", country = "us") {
  return GET(new Request(`https://shop.example/api/markdown/x${search}`), {
    params: Promise.resolve({ country, locale: "en" }),
  });
}

describe("GET product listing Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.listMarkets.mockResolvedValue(MARKETS);
    api.listProducts.mockResolvedValue({
      data: [
        {
          name: "Trail Tee",
          slug: "trail-tee",
          price: { amount: "25.00", currency: "USD" },
          original_price: null,
        },
      ],
      meta: { count: 25, pages: 3 },
    });
  });

  it("lists every product with the page's own request", async () => {
    const response = await get();

    // The page's arguments for a guest, down to the trailing undefined
    // token, so both share a cache entry.
    expect(api.listProducts.mock.calls[0]).toStrictEqual([
      { limit: 12, fields: PRODUCT_CARD_FIELDS, page: 1 },
      { locale: "en", country: "US" },
      DEFAULT_SURFACE,
      undefined,
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/products>; rel="canonical"',
    );
    const text = await response.text();
    expect(text).toMatch(/^# All products\n/);
    expect(text).toContain(
      "- [Next page](https://shop.example/us/en/products.md?page=2)",
    );
  });

  it("searches the terms in q, and keeps them in the page links", async () => {
    const response = await get("?q=%20red%20tee%20&page=2");
    const text = await response.text();

    expect(api.listProducts.mock.calls[0][0]).toStrictEqual({
      limit: 12,
      search: "red tee",
      fields: PRODUCT_CARD_FIELDS,
      page: 2,
    });
    expect(text).toMatch(/^# Search results for red tee\n/);
    expect(text).toContain(
      "- Page: https://shop.example/us/en/products?q=red+tee",
    );
    expect(text).toContain(
      "- [Previous page](https://shop.example/us/en/products.md?q=red+tee)\n- [Next page](https://shop.example/us/en/products.md?q=red+tee&page=3)",
    );
  });

  it("treats blank search terms as no search", async () => {
    const text = await (await get("?q=%20%20")).text();

    expect(api.listProducts.mock.calls[0][0]).not.toHaveProperty("search");
    expect(text).toMatch(/^# All products\n/);
  });

  it("does not search or echo terms longer than the search box takes", async () => {
    const query = "a".repeat(101);
    const response = await get(`?q=${query}`);
    const text = await response.text();

    expect(api.listProducts).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(text).toContain("nothing was searched");
    expect(text).not.toContain(query);
  });

  it("answers 503 when the products cannot be loaded", async () => {
    api.listProducts.mockRejectedValue(new Error("down"));

    expect((await get()).status).toBe(503);
  });

  it("answers 404 for a country no Market serves", async () => {
    expect((await get("", "fr")).status).toBe(404);
    expect(api.listProducts).not.toHaveBeenCalled();
  });
});
