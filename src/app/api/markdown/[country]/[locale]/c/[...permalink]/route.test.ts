// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCategory: vi.fn(),
  listProducts: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/categories", () => ({
  cachedGetCategory: api.getCategory,
  cachedListCategoryProducts: api.listProducts,
}));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));

import { CATEGORY_PAGE_EXPAND, PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
import { GET } from "./route";

function get(permalink: string[]) {
  return GET(new Request("https://shop.example/"), {
    params: Promise.resolve({ country: "us", locale: "en", permalink }),
  });
}

describe("GET category Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.listMarkets.mockResolvedValue({
      data: [
        {
          countries: [{ iso: "US" }],
          default_locale: "en",
          supported_locales: ["en"],
        },
      ],
    });
    api.getCategory.mockResolvedValue({
      id: "ctg_1",
      name: "T-Shirts",
      permalink: "men/t-shirts",
      description: "",
      children: [],
    });
    api.listProducts.mockResolvedValue({
      data: [
        {
          name: "Trail Tee",
          slug: "trail-tee",
          price: { amount: "25.00", currency: "USD" },
          original_price: null,
        },
      ],
      meta: { count: 1 },
    });
  });

  it("answers with the category and its first page of products", async () => {
    const response = await get(["men", "t-shirts"]);

    const options = { locale: "en", country: "US" };
    expect(api.getCategory).toHaveBeenCalledWith(
      "men/t-shirts",
      { expand: CATEGORY_PAGE_EXPAND },
      options,
    );
    // The same arguments as the page's first page for a guest, down to the
    // trailing undefined token, so they share a cache entry.
    expect(api.listProducts.mock.calls[0]).toStrictEqual([
      "ctg_1",
      {
        limit: 12,
        in_category: "ctg_1",
        fields: PRODUCT_CARD_FIELDS,
        page: 1,
      },
      options,
      undefined,
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/c/men/t-shirts>; rel="canonical"',
    );
    expect(await response.text()).toContain(
      "- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 25.00 USD",
    );
  });

  it("answers 404 for an unknown category", async () => {
    api.getCategory.mockRejectedValue(
      new SpreeError({ error: { code: "record_not_found", message: "" } }, 404),
    );

    const response = await get(["gone"]);

    expect(response.status).toBe(404);
    expect(api.listProducts).not.toHaveBeenCalled();
  });

  it("answers 503 when the products cannot be loaded", async () => {
    api.listProducts.mockRejectedValue(new Error("down"));

    const response = await get(["men"]);

    expect(response.status).toBe(503);
  });

  it.each([[["men", ".."]], [["men", "%2e%2e"]], [["%2E", "men"]]])(
    "refuses permalink %j, which would change the API path",
    async (permalink) => {
      const response = await get(permalink);

      expect(response.status).toBe(404);
      expect(api.getCategory).not.toHaveBeenCalled();
    },
  );

  it("answers 404 for a country no Market serves, without loading the category", async () => {
    const response = await GET(new Request("https://shop.example/"), {
      params: Promise.resolve({
        country: "fr",
        locale: "en",
        permalink: ["men"],
      }),
    });

    expect(response.status).toBe(404);
    expect(api.getCategory).not.toHaveBeenCalled();
  });
});
