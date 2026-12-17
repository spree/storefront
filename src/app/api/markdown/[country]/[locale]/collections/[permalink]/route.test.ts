// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCollection: vi.fn(),
  listProducts: vi.fn(),
  listMarkets: vi.fn(),
}));

vi.mock("@/lib/data/collections", () => ({
  cachedGetCollection: api.getCollection,
  cachedListCollectionProducts: api.listProducts,
}));
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: api.listMarkets,
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));

import { PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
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

function get(permalink: string, search = "") {
  return GET(new Request(`https://shop.example/api/markdown/x${search}`), {
    params: Promise.resolve({ country: "us", locale: "en", permalink }),
  });
}

describe("GET collection Markdown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.listMarkets.mockResolvedValue(MARKETS);
    api.getCollection.mockResolvedValue({
      id: "coll_1",
      name: "Summer Sale",
      permalink: "summer-sale",
      description: "",
      description_html: "",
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
      meta: { count: 13, pages: 2 },
    });
  });

  it("answers with the collection and the page of products ?page= names", async () => {
    const response = await get("summer-sale", "?page=2");

    expect(api.getCollection).toHaveBeenCalledWith("summer-sale", {
      country: "US",
      locale: "en",
    });
    expect(api.listProducts.mock.calls[0]).toStrictEqual([
      "coll_1",
      { limit: 12, fields: PRODUCT_CARD_FIELDS, page: 2 },
      { locale: "en", country: "US" },
      undefined,
    ]);
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/collections/summer-sale>; rel="canonical"',
    );
    const text = await response.text();
    expect(text).toMatch(/^# Summer Sale\n/);
    expect(text).toContain(
      "- [Previous page](https://shop.example/us/en/collections/summer-sale.md)",
    );
  });

  it("answers 404 for an unknown collection", async () => {
    api.getCollection.mockResolvedValue(null);

    const response = await get("gone");

    expect(response.status).toBe(404);
    expect(api.listProducts).not.toHaveBeenCalled();
  });

  it.each(["..", "%2e%2e"])(
    "refuses permalink %s, which would change the API path",
    async (permalink) => {
      expect((await get(permalink)).status).toBe(404);
      expect(api.getCollection).not.toHaveBeenCalled();
    },
  );

  it("answers 503 when the products cannot be loaded", async () => {
    api.listProducts.mockRejectedValue(new Error("down"));

    expect((await get("summer-sale")).status).toBe(503);
  });
});
