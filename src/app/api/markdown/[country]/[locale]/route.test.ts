// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getStore: vi.fn(),
  getHeroCollection: vi.fn(),
  getCollections: vi.fn(),
  listCollectionProducts: vi.fn(),
  listProducts: vi.fn(),
  getCategories: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/store", () => ({ getStore: api.getStore }));
vi.mock("@/lib/data/collections", () => ({
  getHeroCollection: api.getHeroCollection,
  getCollections: api.getCollections,
  cachedListCollectionProducts: api.listCollectionProducts,
}));
vi.mock("@/lib/data/products", () => ({
  cachedListProducts: api.listProducts,
}));
vi.mock("@/lib/data/categories", () => ({ getCategories: api.getCategories }));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));

import { GET } from "./route";

const TEE = {
  name: "Trail Tee",
  slug: "trail-tee",
  price: { amount: "25.00", currency: "USD" },
  original_price: null,
};

function get(country = "us", locale = "en") {
  return GET(new Request("https://shop.example/api/markdown/x"), {
    params: Promise.resolve({ country, locale }),
  });
}

describe("GET home page Markdown", () => {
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
    api.getStore.mockResolvedValue({
      id: "store_1",
      name: "Acme [Outdoor]",
      meta_description: "Gear <b>made</b> to last.",
    });
    api.getHeroCollection.mockResolvedValue({
      name: "Summer Sale",
      permalink: "summer-sale",
      description: "Up to half off.",
      custom_fields: [],
    });
    api.getCollections.mockResolvedValue({
      data: [
        {
          id: "coll_1",
          name: "Summer Sale",
          permalink: "summer-sale",
          products_count: 1,
        },
      ],
    });
    api.listCollectionProducts.mockResolvedValue({ data: [TEE] });
    api.listProducts.mockResolvedValue({ data: [TEE] });
    api.getCategories.mockResolvedValue({
      data: [
        {
          name: "Men",
          permalink: "men",
          image_url: null,
          square_image_url: null,
        },
      ],
    });
  });

  it("answers with the content of the home page", async () => {
    const response = await get();

    expect(response.status).toBe(200);
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en>; rel="canonical"',
    );
    expect(await response.text()).toBe(`# Acme \\[Outdoor\\]

- Page: https://shop.example/us/en

Gear made to last.

## Summer Sale

Up to half off.

- Collection: [Summer Sale](https://shop.example/us/en/collections/summer-sale.md)

## Products in Summer Sale

- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 25.00 USD

- [View all of Summer Sale](https://shop.example/us/en/collections/summer-sale.md)

## Featured categories

- [Men](https://shop.example/us/en/c/men.md)

## More

- [All products](https://shop.example/us/en/products.md)
- [Collections](https://shop.example/us/en/collections.md)
- [Store index for AI agents](/llms.txt)
`);
    // Guest prices: no customer token.
    expect(api.listCollectionProducts.mock.calls[0][3]).toBeUndefined();
    expect(api.listProducts).not.toHaveBeenCalled();
  });

  it("lists featured products when no collection has any", async () => {
    api.getHeroCollection.mockResolvedValue(null);
    api.getCollections.mockResolvedValue({ data: [] });

    const text = await (await get()).text();

    expect(text).toContain(
      "## Featured products\n\n- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 25.00 USD",
    );
    expect(text).not.toContain("Summer Sale");
  });

  it.each([
    ["products", "trail-tee"],
    ["de", "de"],
    ["us", "de"],
  ])("answers 404 for /%s/%s.md, which is no home page", async (...path) => {
    expect((await get(...path)).status).toBe(404);
  });

  it("answers 503 rather than publish the placeholder store name", async () => {
    api.getStore.mockResolvedValue({
      id: "",
      name: "Spree Store",
      meta_description: null,
    });

    expect((await get()).status).toBe(503);
  });

  it("answers 503, not 404, when a listed collection is gone", async () => {
    api.getCollections.mockRejectedValue(
      new SpreeError({ error: { code: "record_not_found", message: "" } }, 404),
    );

    expect((await get()).status).toBe(503);
  });

  it("answers 503 when the Store API fails", async () => {
    api.getCollections.mockRejectedValue(new Error("down"));

    expect((await get()).status).toBe(503);
  });
});
