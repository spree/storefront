import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  marketsList: vi.fn(),
  productsList: vi.fn(),
  categoriesList: vi.fn(),
  policiesList: vi.fn(),
}));

const cache = vi.hoisted(() => ({
  life: vi.fn(),
  tag: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({
    markets: { list: api.marketsList },
    products: { list: api.productsList },
    categories: { list: api.categoriesList },
    policies: { list: api.policiesList },
  }),
}));

vi.mock("next/cache", () => ({
  cacheLife: cache.life,
  cacheTag: cache.tag,
}));

import {
  getSitemapCategoryPage,
  getSitemapPolicyPage,
  getSitemapResourceCount,
} from "@/lib/data/sitemap";

function policy(index: number) {
  return {
    id: `pol_${index}`,
    name: `Policy ${index}`,
    slug: `policy-${index}`,
    body: null,
    body_html: null,
    updated_at: "2026-11-02T10:00:00.000Z",
  };
}

describe("sitemap data cache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts only categories that produce sitemap URLs", async () => {
    api.categoriesList.mockResolvedValue({
      data: [],
      meta: { count: 19 },
    });

    await expect(
      getSitemapResourceCount("categories", "market-1", {
        country: "US",
        locale: "en",
      }),
    ).resolves.toBe(19);

    expect(api.categoriesList).toHaveBeenCalledWith(
      { page: 1, limit: 1, parent_id_not_null: true },
      { country: "US", locale: "en" },
    );
    expect(cache.life).toHaveBeenCalledWith("tenMinutes");
    expect(cache.tag).toHaveBeenCalledWith(
      "sitemap",
      "categories",
      "sitemap-market:market-1",
    );
  });

  it("keeps root categories out of cached sitemap pages", async () => {
    api.categoriesList.mockResolvedValue({ data: [], meta: { count: 0 } });

    await getSitemapCategoryPage("market-1", 2, 100, {
      country: "US",
      locale: "de",
    });

    expect(api.categoriesList).toHaveBeenCalledWith(
      { page: 2, limit: 100, parent_id_not_null: true },
      { country: "US", locale: "de" },
    );
  });

  it("counts policies from the unpaginated policies list", async () => {
    api.policiesList.mockResolvedValue({
      data: [policy(1), policy(2), policy(3)],
    });

    await expect(
      getSitemapResourceCount("policies", "market-1", {
        country: "US",
        locale: "de",
      }),
    ).resolves.toBe(3);

    expect(api.policiesList).toHaveBeenCalledWith({
      country: "US",
      locale: "de",
    });
    expect(cache.tag).toHaveBeenCalledWith(
      "sitemap",
      "policies",
      "sitemap-market:market-1",
    );
  });

  it("pages policies by slicing the list", async () => {
    api.policiesList.mockResolvedValue({
      data: Array.from({ length: 5 }, (_, index) => policy(index)),
    });
    const options = { country: "US", locale: "en" } as const;

    await expect(
      getSitemapPolicyPage("market-1", 1, 2, options),
    ).resolves.toEqual([policy(0), policy(1)]);
    await expect(
      getSitemapPolicyPage("market-1", 3, 2, options),
    ).resolves.toEqual([policy(4)]);
    await expect(
      getSitemapPolicyPage("market-1", 4, 2, options),
    ).resolves.toEqual([]);
  });

  it("rejects the policy count when the policies request fails", async () => {
    api.policiesList.mockRejectedValue(new Error("policies down"));

    await expect(
      getSitemapResourceCount("policies", "market-1", {
        country: "US",
        locale: "en",
      }),
    ).rejects.toThrow("policies down");
  });
});
