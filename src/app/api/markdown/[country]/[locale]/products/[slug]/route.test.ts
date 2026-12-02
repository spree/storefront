// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getProduct: vi.fn(),
  storeUrl: "https://shop.example" as string | undefined,
}));

vi.mock("@/lib/data/products", () => ({ cachedGetProduct: api.getProduct }));
vi.mock("@/lib/spree", () => ({
  DEFAULT_SURFACE: "dtc",
  isMarketplaceEnabled: () => false,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => api.storeUrl,
}));

import { PRODUCT_PAGE_EXPAND } from "@/lib/data/cached";
import { GET } from "./route";

const product = {
  name: "Trail Tee",
  slug: "trail-tee",
  description: null,
  description_html: null,
  purchasable: true,
  in_stock: true,
  price: { amount: "25.00", currency: "EUR", compare_at_amount: null },
  original_price: null,
  variants: [],
};

function get(country: string, locale: string, slug: string) {
  return GET(new Request("https://shop.example/"), {
    params: Promise.resolve({ country, locale, slug }),
  });
}

describe("GET product Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.storeUrl = "https://shop.example";
    api.getProduct.mockResolvedValue(product);
  });

  it("answers with the product as Markdown in the URL's market", async () => {
    const response = await get("DE", "de", "trail-tee");

    expect(api.getProduct).toHaveBeenCalledWith(
      "trail-tee",
      PRODUCT_PAGE_EXPAND,
      { locale: "de", country: "de" },
      "dtc",
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/de/de/products/trail-tee>; rel="canonical"',
    );
    expect(response.headers.get("Cache-Control")).toBe(
      "private, no-cache, no-store, max-age=0, must-revalidate",
    );
    const text = await response.text();
    expect(text).toMatch(/^# Trail Tee\n/);
    expect(text).toContain("- Price: 25.00 EUR");
  });

  it("links relative paths when no store URL is configured", async () => {
    api.storeUrl = undefined;

    const response = await get("us", "en", "trail-tee");

    expect(response.headers.get("Link")).toBe(
      '</us/en/products/trail-tee>; rel="canonical"',
    );
  });

  it("answers 404 in Markdown for an unknown product", async () => {
    api.getProduct.mockRejectedValue(
      new SpreeError({ error: { code: "record_not_found", message: "" } }, 404),
    );

    const response = await get("us", "en", "gone");

    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(await response.text()).toMatch(/^# Not found\n/);
  });

  it("answers 503 when the Store API is down", async () => {
    api.getProduct.mockRejectedValue(new TypeError("fetch failed"));

    const response = await get("us", "en", "trail-tee");

    expect(response.status).toBe(503);
    expect(await response.text()).toMatch(/^# Temporarily unavailable\n/);
  });

  it.each([
    ["us", "xx", "trail-tee"],
    ["usa", "en", "trail-tee"],
    ["us", "en", "../carts"],
    ["us", "en", "a?b"],
  ])(
    "answers 404 for /%s/%s/products/%s without calling the API",
    async (country, locale, slug) => {
      const response = await get(country, locale, slug);

      expect(response.status).toBe(404);
      expect(api.getProduct).not.toHaveBeenCalled();
    },
  );
});
