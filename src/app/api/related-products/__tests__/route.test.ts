import { beforeEach, describe, expect, it, vi } from "vitest";

const { getRelatedProducts, getLiveAccessToken, isCatalogClosedToVisitor } =
  vi.hoisted(() => ({
    getRelatedProducts: vi.fn(),
    getLiveAccessToken: vi.fn<() => Promise<string | undefined>>(),
    isCatalogClosedToVisitor: vi.fn<() => Promise<boolean>>(),
  }));

vi.mock("@/lib/data/related-products", () => ({ getRelatedProducts }));
vi.mock("@/lib/spree", () => ({ getLiveAccessToken }));
vi.mock("@/lib/data/storefront-access", () => ({ isCatalogClosedToVisitor }));

import { GET } from "@/app/api/related-products/route";
import { RELATED_PRODUCTS_MAX_AGE } from "@/lib/utils/related-products";

function request(query: string): Promise<Response> {
  return GET(new Request(`http://localhost/api/related-products?${query}`));
}

const VALID = "category_id=ctg_1&product_id=prod_1&country=us&locale=en";

describe("GET /api/related-products", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isCatalogClosedToVisitor.mockResolvedValue(false);
    getRelatedProducts.mockResolvedValue([{ id: "prod_2" }]);
  });

  it("answers the category's other products for the market", async () => {
    getLiveAccessToken.mockResolvedValue(undefined);

    const response = await request(VALID);

    expect(await response.json()).toEqual({ products: [{ id: "prod_2" }] });
    expect(getRelatedProducts).toHaveBeenCalledWith({
      categoryId: "ctg_1",
      productId: "prod_1",
      market: { country: "US", locale: "en" },
    });
    expect(response.headers.get("Cache-Control")).toBe(
      `private, max-age=${RELATED_PRODUCTS_MAX_AGE}`,
    );
    expect(response.headers.get("Vary")).toBe("Cookie");
  });

  it("never stores a signed-in customer's products", async () => {
    getLiveAccessToken.mockResolvedValue("customer-jwt");

    const response = await request(VALID);

    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("shows a guest nothing when the store is closed to visitors", async () => {
    isCatalogClosedToVisitor.mockResolvedValue(true);

    const response = await request(VALID);

    expect(await response.json()).toEqual({ products: [] });
    expect(getRelatedProducts).not.toHaveBeenCalled();
  });

  it.each([
    "product_id=prod_1&country=us&locale=en",
    "category_id=ctg/../1&product_id=prod_1&country=us&locale=en",
    "category_id=ctg_1&product_id=prod_1&locale=en",
  ])("refuses a malformed request: %s", async (query) => {
    const response = await request(query);

    expect(response.status).toBe(400);
    expect(getRelatedProducts).not.toHaveBeenCalled();
  });
});
