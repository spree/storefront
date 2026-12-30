import { beforeEach, describe, expect, it, vi } from "vitest";

const { list, get, filters, getLiveAccessToken } = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  filters: vi.fn(),
  getLiveAccessToken: vi.fn<() => Promise<string | undefined>>(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ products: { list, get, filters } }),
  getLocaleOptions: vi.fn().mockResolvedValue({ country: "us", locale: "en" }),
  getLiveAccessToken,
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import {
  getProduct,
  getProductFilters,
  getProducts,
} from "@/lib/data/products";

const options = { country: "us", locale: "en" };

describe("products data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    list.mockResolvedValue({ data: [], meta: { count: 0 } });
    get.mockResolvedValue({ id: "prod_1" });
    filters.mockResolvedValue({ filters: [] });
  });

  it("sends a signed-in customer's token so their catalog applies", async () => {
    getLiveAccessToken.mockResolvedValue("customer-jwt");

    await getProducts({ page: 1 });
    await getProduct("polo", { expand: ["variants"] });
    await getProductFilters({ q: "polo" });

    const withToken = { ...options, token: "customer-jwt" };
    expect(list).toHaveBeenCalledWith({ page: 1 }, withToken);
    expect(get).toHaveBeenCalledWith(
      "polo",
      { expand: ["variants"] },
      withToken,
    );
    expect(filters).toHaveBeenCalledWith({ q: "polo" }, withToken);
  });

  it("sends no token for a guest", async () => {
    getLiveAccessToken.mockResolvedValue(undefined);

    await getProducts();
    await getProduct("polo");
    await getProductFilters();

    expect(list).toHaveBeenCalledWith(undefined, options);
    expect(get).toHaveBeenCalledWith("polo", { expand: [] }, options);
    expect(filters).toHaveBeenCalledWith(undefined, options);
  });
});
