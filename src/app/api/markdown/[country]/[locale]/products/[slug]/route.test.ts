// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getProduct: vi.fn(),
  listMarkets: vi.fn(),
  storeUrl: "https://shop.example" as string | undefined,
  isMissing: vi.fn(),
}));

vi.mock("@/lib/data/products", () => ({ cachedGetProduct: api.getProduct }));
vi.mock("@/lib/spree/missing-resource", () => ({
  isMissingStorefrontResource: api.isMissing,
}));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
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
    api.listMarkets.mockResolvedValue({
      data: [
        {
          countries: [{ iso: "US" }],
          default_locale: "en",
          supported_locales: ["en"],
        },
        {
          countries: [{ iso: "DE" }, { iso: "AT" }],
          default_locale: "de",
          supported_locales: ["de", "en"],
        },
      ],
    });
  });

  it("answers with the product as Markdown in the URL's market", async () => {
    const response = await get("DE", "de", "trail-tee");

    // The same arguments as the page for a guest, down to the trailing
    // undefined token, so they share a cache entry.
    expect(api.getProduct.mock.calls[0]).toStrictEqual([
      "trail-tee",
      PRODUCT_PAGE_EXPAND,
      { locale: "de", country: "de" },
      "dtc",
      undefined,
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/de/de/products/trail-tee>; rel="canonical"',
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

  it("answers 404 when the cache hands back the Store API's 404 without its status", async () => {
    // How an error thrown inside "use cache" reaches the route.
    const rebuilt = Object.assign(new Error("Product not found"), {
      name: "SpreeError",
    });
    api.getProduct.mockRejectedValue(rebuilt);
    api.isMissing.mockResolvedValue(true);

    const response = await get("us", "en", "gone");

    expect(api.isMissing).toHaveBeenCalledWith("/products/gone", {
      country: "us",
      locale: "en",
    });
    expect(response.status).toBe(404);
  });

  it("answers 503 when the Markets cannot be loaded", async () => {
    api.listMarkets.mockRejectedValue(new TypeError("fetch failed"));

    const response = await get("us", "en", "trail-tee");

    expect(response.status).toBe(503);
    expect(api.getProduct).not.toHaveBeenCalled();
  });

  it("answers 503 when the Store API is down", async () => {
    api.getProduct.mockRejectedValue(new TypeError("fetch failed"));
    api.isMissing.mockResolvedValue(false);

    const response = await get("us", "en", "trail-tee");

    expect(response.status).toBe(503);
    expect(await response.text()).toMatch(/^# Temporarily unavailable\n/);
  });

  it.each([
    ["us", "xx", "trail-tee"],
    ["usa", "en", "trail-tee"],
    ["fr", "en", "trail-tee"],
    ["us", "de", "trail-tee"],
    ["us", "en", "../carts"],
    ["us", "en", ".."],
    ["us", "en", "%2e%2e"],
    ["us", "en", ".%2E"],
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
