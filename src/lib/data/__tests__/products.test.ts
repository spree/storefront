import { SpreeError } from "@spree/sdk";
import { cacheLife } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { list, get, filters, getCatalogBuyer } = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  filters: vi.fn(),
  getCatalogBuyer:
    vi.fn<() => Promise<{ token: string; company?: string } | undefined>>(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ products: { list, get, filters } }),
  getLocaleOptions: vi.fn().mockResolvedValue({ country: "us", locale: "en" }),
  getCatalogBuyer,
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
    getCatalogBuyer.mockResolvedValue({ token: "customer-jwt" });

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
    getCatalogBuyer.mockResolvedValue(undefined);

    await getProducts();
    await getProduct("polo");
    await getProductFilters();

    expect(list).toHaveBeenCalledWith(undefined, options);
    expect(get).toHaveBeenCalledWith("polo", { expand: [] }, options);
    expect(filters).toHaveBeenCalledWith(undefined, options);
  });

  describe("for the company the customer chose", () => {
    const buyer = { token: "customer-jwt", company: "comp_1" };
    const refusal = (code: string) =>
      new SpreeError({ error: { code, message: "Refused" } }, 403);

    beforeEach(() => getCatalogBuyer.mockResolvedValue(buyer));

    it("names it in every read", async () => {
      await getProducts();
      await getProduct("polo");
      await getProductFilters();

      const asCompany = { ...options, ...buyer };
      expect(list).toHaveBeenCalledWith(undefined, asCompany);
      expect(get).toHaveBeenCalledWith("polo", { expand: [] }, asCompany);
      expect(filters).toHaveBeenCalledWith(undefined, asCompany);
      expect(cacheLife).toHaveBeenCalledWith("catalog");
    });

    it.each(["company_not_permitted", "company_not_active"])(
      "shows the page without it after %s, for a moment only",
      async (code) => {
        get.mockRejectedValueOnce(refusal(code));

        expect(await getProduct("polo")).toEqual({
          id: "prod_1",
          companyRefused: true,
        });
        expect(get).toHaveBeenLastCalledWith(
          "polo",
          { expand: [] },
          { ...options, token: "customer-jwt" },
        );
        expect(cacheLife).toHaveBeenCalledExactlyOnceWith("seconds");
      },
    );

    it("passes any other failure on", async () => {
      get.mockRejectedValueOnce(refusal("access_denied"));
      await expect(getProduct("polo")).rejects.toThrow("Refused");
      expect(get).toHaveBeenCalledOnce();
    });
  });
});
