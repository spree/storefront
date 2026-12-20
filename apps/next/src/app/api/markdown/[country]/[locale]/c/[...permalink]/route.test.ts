// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCategory: vi.fn(),
  listProducts: vi.fn(),
  listMarkets: vi.fn(),
  isMissing: vi.fn(),
}));

vi.mock("@/lib/spree/missing-resource", () => ({
  isMissingStorefrontResource: api.isMissing,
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

function get(permalink: string[], search = "") {
  return GET(new Request(`https://shop.example/${search}`), {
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
      meta: { count: 1, pages: 1 },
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

  it("answers with the page of products that ?page= names", async () => {
    api.listProducts.mockResolvedValue({
      data: [
        {
          name: "Trail Tee",
          slug: "trail-tee",
          price: { amount: "25.00", currency: "USD" },
          original_price: null,
        },
      ],
      meta: { count: 30, pages: 3 },
    });

    const response = await get(["men", "t-shirts"], "?page=2");
    const text = await response.text();

    expect(api.listProducts.mock.calls[0][1]).toMatchObject({ page: 2 });
    // The canonical stays the HTML page, which has no numbered pages.
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/c/men/t-shirts>; rel="canonical"',
    );
    expect(text).toContain("Page 2 of 3 (30 products).");
    expect(text).toContain(
      "- [Previous page](https://shop.example/us/en/c/men/t-shirts.md)\n- [Next page](https://shop.example/us/en/c/men/t-shirts.md?page=3)",
    );
  });

  it.each(["?page=0", "?page=abc", "?page=-1"])(
    "reads %s as the first page",
    async (search) => {
      await get(["men"], search);

      expect(api.listProducts.mock.calls[0][1]).toMatchObject({ page: 1 });
    },
  );

  it("answers a page past the end as the HTML listings do, with a link back", async () => {
    api.listProducts.mockResolvedValue({
      data: [],
      meta: { count: 30, pages: 3 },
    });

    const response = await get(["men", "t-shirts"], "?page=9");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain(
      "Page 9 is past the end of this listing: it has 3 pages (30 products).\n\n- [First page](https://shop.example/us/en/c/men/t-shirts.md)",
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

  it("answers 404 when the cache hands back the Store API's 404 without its status", async () => {
    // How an error thrown inside "use cache" reaches the route.
    const rebuilt = Object.assign(new Error("Category not found"), {
      name: "SpreeError",
    });
    api.getCategory.mockRejectedValue(rebuilt);
    api.isMissing.mockResolvedValue(true);

    const response = await get(["men", "gone"]);

    expect(api.isMissing).toHaveBeenCalledWith(
      "/c/men/gone",
      {
        country: "US",
        locale: "en",
      },
      { fresh: true },
    );
    expect(response.status).toBe(404);
  });

  it("answers 503 when the products cannot be loaded", async () => {
    api.listProducts.mockRejectedValue(new Error("down"));
    api.isMissing.mockResolvedValue(false);

    const response = await get(["men"]);

    expect(response.status).toBe(503);
  });

  it.each([
    [["men", ".."]],
    [["men", "%2e%2e"]],
    [["%2E", "men"]],
    [["..\t", "..\t", "customers"]],
    [["men", "..\n"]],
    [["..\r"]],
    [["men", "..%09"]],
  ])(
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
