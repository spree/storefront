import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({
  connection: vi.fn(),
}));

const api = vi.hoisted(() => ({
  marketsList: vi.fn(),
  productsList: vi.fn(),
  categoriesList: vi.fn(),
  collectionsList: vi.fn(),
  sellersList: vi.fn(),
  policiesList: vi.fn(),
}));

const marketplace = vi.hoisted(() => ({ enabled: false }));

vi.mock("@/lib/spree", () => ({
  isMarketplaceEnabled: () => marketplace.enabled,
}));

vi.mock("@/lib/data/sitemap", () => ({
  getSitemapMarkets: async (options: { country: string; locale: string }) =>
    (await api.marketsList(options)).data,
  getSitemapResourceCount: async (
    resource:
      | "products"
      | "categories"
      | "collections"
      | "sellers"
      | "policies",
    _marketId: string,
    options: { country: string; locale: string },
  ) => {
    if (resource === "policies") {
      return (await api.policiesList(options)).data.length;
    }
    const query = { page: 1, limit: 1 };
    const response = await {
      products: () => api.productsList(query, options),
      categories: () =>
        api.categoriesList({ ...query, parent_id_not_null: true }, options),
      collections: () => api.collectionsList(query, options),
      sellers: () => api.sellersList(query, options),
    }[resource]();
    return response.meta.count;
  },
  getSitemapCollectionPage: async (
    _marketId: string,
    page: number,
    limit: number,
    options: { country: string; locale: string },
  ) => (await api.collectionsList({ page, limit }, options)).data,
  getSitemapSellerPage: async (
    _marketId: string,
    page: number,
    limit: number,
    options: { country: string; locale: string },
  ) => (await api.sellersList({ page, limit }, options)).data,
  getSitemapPolicyPage: async (
    _marketId: string,
    page: number,
    limit: number,
    options: { country: string; locale: string },
  ) =>
    (await api.policiesList(options)).data.slice(
      (page - 1) * limit,
      page * limit,
    ),
  getSitemapProductPage: async (
    _marketId: string,
    page: number,
    limit: number,
    options: { country: string; locale: string },
  ) =>
    (await api.productsList({ page, limit, expand: ["media"] }, options)).data,
  getSitemapCategoryPage: async (
    _marketId: string,
    page: number,
    limit: number,
    options: { country: string; locale: string },
  ) =>
    (
      await api.categoriesList(
        { page, limit, parent_id_not_null: true },
        options,
      )
    ).data,
}));

vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: () => api.marketsList({ country: "us", locale: "en" }),
}));

vi.mock("@/lib/store", () => ({
  ensureProtocol: (url: string) => url,
  getDefaultCountry: () => "us",
  getDefaultLocale: () => "en",
  getStoreUrl: () => "https://store.example",
}));

function marketCountries(...isos: string[]) {
  return [
    {
      id: "market-1",
      default: true,
      default_locale: "en",
      supported_locales: ["en"],
      countries: isos.map((iso) => ({ iso })),
    },
  ];
}

function mockCatalog(
  productCount: number,
  categoryCount: number,
  collectionCount = 0,
): void {
  api.productsList.mockImplementation(
    async ({ page, limit }: { page: number; limit: number }) => {
      if (limit === 1) {
        return { data: [], meta: { count: productCount } };
      }

      return {
        data: Array.from({ length: limit }, (_, index) => ({
          id: `product-${(page - 1) * limit + index}`,
          slug: `p-${(page - 1) * limit + index}`,
        })),
        meta: { count: productCount },
      };
    },
  );
  api.categoriesList.mockImplementation(
    async ({ page, limit }: { page: number; limit: number }) => {
      if (limit === 1) {
        return { data: [], meta: { count: categoryCount } };
      }

      return {
        data: Array.from({ length: limit }, (_, index) => ({
          id: `category-${(page - 1) * limit + index}`,
          permalink: `c-${(page - 1) * limit + index}`,
          is_root: false,
        })),
        meta: { count: categoryCount },
      };
    },
  );
  api.collectionsList.mockImplementation(
    async ({ page, limit }: { page: number; limit: number }) => ({
      data:
        limit === 1
          ? []
          : Array.from({ length: collectionCount }, (_, index) => ({
              id: `collection-${(page - 1) * limit + index}`,
              permalink: `col-${(page - 1) * limit + index}`,
            })),
      meta: { count: collectionCount },
    }),
  );
}

describe("localized sitemap generation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    marketplace.enabled = false;
    api.policiesList.mockResolvedValue({ data: [] });
  });

  it("lists collections after categories, then sellers when the marketplace is enabled", async () => {
    marketplace.enabled = true;
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 1, 1);
    api.sellersList.mockImplementation(
      async ({ page, limit }: { page: number; limit: number }) => ({
        data:
          limit === 1
            ? []
            : Array.from({ length: 2 }, (_, index) => ({
                id: `seller-${(page - 1) * limit + index}`,
                slug: `s-${(page - 1) * limit + index}`,
              })),
        meta: { count: 2 },
      }),
    );
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries.map((entry) => entry.url)).toEqual([
      "https://store.example/us/en",
      "https://store.example/us/en/products",
      "https://store.example/us/en/collections",
      "https://store.example/us/en/sellers",
      "https://store.example/us/en/products/p-0",
      "https://store.example/us/en/c/c-0",
      "https://store.example/us/en/collections/col-0",
      "https://store.example/us/en/sellers/s-0",
      "https://store.example/us/en/sellers/s-1",
    ]);
  });

  it("keeps products and categories when the seller count fails", async () => {
    marketplace.enabled = true;
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 1);
    api.sellersList.mockRejectedValue(new Error("sellers endpoint down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries.map((entry) => entry.url)).toEqual(
      expect.arrayContaining([
        "https://store.example/us/en/products/p-0",
        "https://store.example/us/en/c/c-0",
      ]),
    );
    expect(entries.some((entry) => entry.url.includes("/sellers/"))).toBe(
      false,
    );
    consoleError.mockRestore();
  });

  it("keeps products and categories when the collection count fails", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 1);
    api.collectionsList.mockRejectedValue(new Error("collections down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries.map((entry) => entry.url)).toEqual(
      expect.arrayContaining([
        "https://store.example/us/en/products/p-0",
        "https://store.example/us/en/c/c-0",
      ]),
    );
    expect(entries.some((entry) => entry.url.includes("/collections/"))).toBe(
      false,
    );
    consoleError.mockRestore();
  });

  it("keeps product positions when an optional count fails only during discovery", async () => {
    // Two locales of 3 static pages + 4,990 products fill 9,986 positions;
    // their 40 collections push the total past one 10,000-URL chunk.
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(4_990, 0, 20);
    const workingCollections = api.collectionsList.getMockImplementation();
    api.collectionsList.mockRejectedValue(new Error("collections down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { default: sitemap, generateSitemaps } = await import(
      "@/app/sitemap"
    );

    await expect(generateSitemaps()).resolves.toEqual([{ id: 0 }]);

    // Collections recover before the advertised chunk is requested.
    api.collectionsList.mockImplementation(
      workingCollections as NonNullable<typeof workingCollections>,
    );
    const chunk0 = (await sitemap({ id: Promise.resolve("0") })).map(
      (entry) => entry.url,
    );
    const chunk1 = (await sitemap({ id: Promise.resolve("1") })).map(
      (entry) => entry.url,
    );

    // Every product is still in the one chunk discovery advertised.
    expect(chunk0).toContain("https://store.example/us/en/products/p-4989");
    expect(chunk0).toContain("https://store.example/ca/en/products/p-4989");
    expect(chunk0.filter((url) => url.includes("/products/"))).toHaveLength(
      9_980,
    );
    // Only collections spill into the chunk discovery didn't advertise.
    expect(chunk1.length).toBeGreaterThan(0);
    expect(chunk1.every((url) => url.includes("/collections/"))).toBe(true);
    consoleError.mockRestore();
  });

  it("never queries sellers when the marketplace is disabled", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 1);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(api.sellersList).not.toHaveBeenCalled();
    expect(entries.some((entry) => entry.url.includes("/sellers"))).toBe(false);
  });

  it("reuses translated catalog pages across countries with the same locale", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(2, 1);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries).toHaveLength(12);
    expect(entries.map((entry) => entry.url)).toEqual(
      expect.arrayContaining([
        "https://store.example/us/en/products/p-0",
        "https://store.example/ca/en/products/p-0",
        "https://store.example/us/en/c/c-0",
        "https://store.example/ca/en/c/c-0",
      ]),
    );
    expect(
      api.productsList.mock.calls.filter(([params]) => params.limit === 100),
    ).toHaveLength(1);
    expect(
      api.categoriesList.mock.calls.filter(([params]) => params.limit === 100),
    ).toHaveLength(1);
  });

  it("calculates sitemap files from locale counts without loading catalog pages", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(30_000, 0);
    const { generateSitemaps } = await import("@/app/sitemap");

    await expect(generateSitemaps()).resolves.toEqual(
      Array.from({ length: 7 }, (_, id) => ({ id })),
    );
    expect(
      api.productsList.mock.calls.filter(([params]) => params.limit === 100),
    ).toHaveLength(0);
    expect(
      api.categoriesList.mock.calls.filter(([params]) => params.limit === 100),
    ).toHaveLength(0);
  });

  it("loads only API pages intersecting the requested sitemap chunk", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(30_000, 0);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("1") });
    const loadedPages = api.productsList.mock.calls
      .filter(([params]) => params.limit === 100)
      .map(([params]) => params.page);

    expect(entries).toHaveLength(10_000);
    expect(entries[0]?.url).toBe("https://store.example/us/en/products/p-9997");
    expect(entries.at(-1)?.url).toBe(
      "https://store.example/us/en/products/p-19996",
    );
    expect(Math.min(...loadedPages)).toBe(100);
    expect(Math.max(...loadedPages)).toBe(200);
    expect(loadedPages).toHaveLength(101);
  });

  it("keeps inventories isolated when Markets share the same locale", async () => {
    api.marketsList.mockResolvedValue({
      data: [
        ...marketCountries("US"),
        {
          ...marketCountries("AS")[0],
          id: "market-2",
          default: false,
        },
      ],
    });
    api.productsList.mockImplementation(
      async (
        { page, limit }: { page: number; limit: number },
        { country }: { country: string },
      ) => {
        const count = country === "us" ? 2 : 0;
        return {
          data:
            limit === 1
              ? []
              : Array.from({ length: count }, (_, index) => ({
                  id: `product-${page}-${index}`,
                  slug: `us-product-${index}`,
                })),
          meta: { count },
        };
      },
    );
    api.categoriesList.mockImplementation(async () => ({
      data: [],
      meta: { count: 0 },
    }));
    api.collectionsList.mockResolvedValue({ data: [], meta: { count: 0 } });
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain("https://store.example/us/en/products/us-product-0");
    expect(urls).not.toContain(
      "https://store.example/as/en/products/us-product-0",
    );
    expect(entries).toHaveLength(8);
    expect(
      api.productsList.mock.calls.filter(([params]) => params.limit === 1),
    ).toHaveLength(2);
  });

  it("does not retain process-level catalog pages across sitemap requests", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 0);
    const { default: sitemap } = await import("@/app/sitemap");

    await sitemap({ id: Promise.resolve("0") });
    await sitemap({ id: Promise.resolve("0") });

    expect(
      api.productsList.mock.calls.filter(([params]) => params.limit === 100),
    ).toHaveLength(2);
  });

  it("keeps categories when a product page request fails", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    api.productsList.mockImplementation(
      async ({ limit }: { limit: number }) => {
        if (limit === 1) return { data: [], meta: { count: 1 } };
        throw new Error("products unavailable");
      },
    );
    api.categoriesList.mockImplementation(
      async ({ limit }: { limit: number }) => ({
        data:
          limit === 1
            ? []
            : [{ id: "category-1", permalink: "coffee", is_root: false }],
        meta: { count: 1 },
      }),
    );
    api.collectionsList.mockResolvedValue({ data: [], meta: { count: 0 } });
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries.map((entry) => entry.url)).toContain(
      "https://store.example/us/en/c/coffee",
    );
    expect(entries.some((entry) => entry.url.includes("/products/p-"))).toBe(
      false,
    );
  });

  it("lists policies for every country and locale after the other resources", async () => {
    api.marketsList.mockResolvedValue({
      data: [
        {
          ...marketCountries("US")[0],
          supported_locales: ["en", "de"],
        },
      ],
    });
    mockCatalog(1, 1, 1);
    api.policiesList.mockImplementation(
      async ({ locale }: { locale: string }) => ({
        data: [
          {
            id: "pol_1",
            name: "Returns",
            slug: locale === "de" ? "rueckgabe" : "returns",
            body: null,
            body_html: null,
            updated_at: "2026-11-02T10:00:00.000Z",
          },
          {
            id: "pol_2",
            name: "Shipping",
            slug: locale === "de" ? "versand" : "shipping",
            body: null,
            body_html: null,
            updated_at: "",
          },
        ],
      }),
    );
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });
    const urls = entries.map((entry) => entry.url);

    expect(urls.slice(-6)).toEqual([
      "https://store.example/us/en/collections/col-0",
      "https://store.example/us/en/policies/returns",
      "https://store.example/us/en/policies/shipping",
      "https://store.example/us/de/collections/col-0",
      "https://store.example/us/de/policies/rueckgabe",
      "https://store.example/us/de/policies/versand",
    ]);
    const returns = entries.find((entry) =>
      entry.url.endsWith("/us/en/policies/returns"),
    );
    expect(returns?.lastModified).toEqual(new Date("2026-11-02T10:00:00.000Z"));
    // A translated policy slug is not guessed at: no alternates.
    expect(returns?.alternates).toBeUndefined();
    const shipping = entries.find((entry) =>
      entry.url.endsWith("/us/en/policies/shipping"),
    );
    expect(shipping).not.toHaveProperty("lastModified");
    // Per locale, one list request to count and one to load the page.
    expect(api.policiesList).toHaveBeenCalledTimes(4);
  });

  it("keeps the catalog when the policies request fails", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(1, 1, 1);
    api.policiesList.mockRejectedValue(new Error("policies down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { default: sitemap, generateSitemaps } = await import(
      "@/app/sitemap"
    );

    await expect(generateSitemaps()).resolves.toEqual([{ id: 0 }]);
    const urls = (await sitemap({ id: Promise.resolve("0") })).map(
      (entry) => entry.url,
    );

    expect(urls).toEqual([
      "https://store.example/us/en",
      "https://store.example/us/en/products",
      "https://store.example/us/en/collections",
      "https://store.example/us/en/products/p-0",
      "https://store.example/us/en/c/c-0",
      "https://store.example/us/en/collections/col-0",
    ]);
    consoleError.mockRestore();
  });

  it("keeps product positions when the policy count fails only during discovery", async () => {
    // Two locales of 3 static pages + 4,990 products fill 9,986 positions;
    // 20 policies each push the total past one 10,000-URL chunk.
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(4_990, 0);
    const policies = Array.from({ length: 20 }, (_, index) => ({
      id: `pol_${index}`,
      name: `Policy ${index}`,
      slug: `policy-${index}`,
      body: null,
      body_html: null,
      updated_at: "2026-11-02T10:00:00.000Z",
    }));
    api.policiesList.mockRejectedValue(new Error("policies down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { default: sitemap, generateSitemaps } = await import(
      "@/app/sitemap"
    );

    await expect(generateSitemaps()).resolves.toEqual([{ id: 0 }]);

    api.policiesList.mockResolvedValue({ data: policies });
    const chunk0 = (await sitemap({ id: Promise.resolve("0") })).map(
      (entry) => entry.url,
    );
    const chunk1 = (await sitemap({ id: Promise.resolve("1") })).map(
      (entry) => entry.url,
    );

    expect(chunk0.filter((url) => url.includes("/products/"))).toHaveLength(
      9_980,
    );
    expect(chunk1.length).toBeGreaterThan(0);
    expect(chunk1.every((url) => url.includes("/policies/"))).toBe(true);
    consoleError.mockRestore();
  });

  it("counts policies when splitting the sitemap into chunks", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(9_997, 0);
    api.policiesList.mockResolvedValue({
      data: [
        {
          id: "pol_1",
          name: "Returns",
          slug: "returns",
          body: null,
          body_html: null,
          updated_at: "2026-11-02T10:00:00.000Z",
        },
      ],
    });
    const { default: sitemap, generateSitemaps } = await import(
      "@/app/sitemap"
    );

    await expect(generateSitemaps()).resolves.toEqual([{ id: 0 }, { id: 1 }]);
    expect(
      (await sitemap({ id: Promise.resolve("1") })).map((entry) => entry.url),
    ).toEqual(["https://store.example/us/en/policies/returns"]);
  });

  it("adds the HTML pages' hreflang cluster to static pages only", async () => {
    api.marketsList.mockResolvedValue({
      data: [
        {
          ...marketCountries("US")[0],
          supported_locales: ["en", "de"],
        },
      ],
    });
    mockCatalog(1, 1);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));

    expect(
      byUrl.get("https://store.example/us/de/products")?.alternates,
    ).toEqual({
      languages: {
        en: "https://store.example/us/en/products",
        de: "https://store.example/us/de/products",
        "x-default": "https://store.example/us/en/products",
      },
    });
    expect(byUrl.get("https://store.example/us/en")?.alternates).toEqual({
      languages: {
        en: "https://store.example/us/en",
        de: "https://store.example/us/de",
        "x-default": "https://store.example/us/en",
      },
    });
    for (const url of [
      "https://store.example/us/en/products/p-0",
      "https://store.example/us/de/products/p-0",
      "https://store.example/us/en/c/c-0",
    ]) {
      expect(byUrl.get(url)).toBeDefined();
      expect(byUrl.get(url)?.alternates).toBeUndefined();
    }
  });

  it("uses regional hreflang codes when Markets span several countries", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US", "CA") });
    mockCatalog(0, 0);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(
      entries.find((entry) => entry.url === "https://store.example/ca/en")
        ?.alternates,
    ).toEqual({
      languages: {
        "en-US": "https://store.example/us/en",
        "en-CA": "https://store.example/ca/en",
        "x-default": "https://store.example/us/en",
      },
    });
  });

  it("leaves alternates out when the store serves a single country and locale", async () => {
    api.marketsList.mockResolvedValue({ data: marketCountries("US") });
    mockCatalog(0, 0);
    const { default: sitemap } = await import("@/app/sitemap");

    const entries = await sitemap({ id: Promise.resolve("0") });

    expect(entries).toHaveLength(3);
    expect(entries.every((entry) => entry.alternates === undefined)).toBe(true);
  });

  it("rejects invalid sitemap chunk identifiers before loading data", async () => {
    const { default: sitemap } = await import("@/app/sitemap");

    await expect(sitemap({ id: Promise.resolve("-1") })).resolves.toEqual([]);
    await expect(sitemap({ id: Promise.resolve("invalid") })).resolves.toEqual(
      [],
    );
    expect(api.marketsList).not.toHaveBeenCalled();
  });
});
