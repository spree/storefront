import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  twitterHandle,
} from "../json-ld";
import { buildLlmsTxt } from "../llms-txt";
import {
  buildCollectionMarkdown,
  buildCollectionsIndexMarkdown,
} from "../markdown/collections";
import { buildCategoryMarkdown, buildProductMarkdown } from "../markdown/pages";
import { buildPolicyMarkdown } from "../markdown/policies";
import { buildProductListingMarkdown } from "../markdown/products-listing";
import {
  buildLocalizedAlternates,
  type HreflangCluster,
  type HreflangTarget,
} from "../metadata/alternates";
import {
  buildCategoriesMetadata,
  buildCategoryMetadata,
  buildCollectionMetadata,
  buildCollectionsMetadata,
  buildHomeMetadata,
  buildProductMetadata,
  buildProductsMetadata,
  buildStoreMetadata,
  categoryTranslationFingerprint,
  collectionsIndexPath,
  collectionTranslationFingerprint,
  productTranslationFingerprint,
} from "../metadata/pages";
import * as fx from "./fixtures";

// Each golden in `__golden__/` is what the storefront produced for the same
// input before this code moved out of the app. Any difference is a change in
// what search engines and agents read: update a golden only on purpose.
function golden(name: string): string {
  return readFileSync(resolve(import.meta.dirname, "__golden__", name), "utf8");
}

/**
 * JSON as a page embeds it, with keys in order. Goldens are compared the same
 * way, so reformatting a golden file does not count as a change.
 */
const json = (value: unknown) => JSON.stringify(value);
const goldenJson = (name: string) => json(JSON.parse(golden(name)));
const urlFor = (path: string) => `https://shop.example/us/en${path}`;
const pagination = (page: number, base: string) => ({
  page,
  pageUrl: (n: number) => (n > 1 ? `${base}.md?page=${n}` : `${base}.md`),
});

describe("JSON-LD output", () => {
  it.each([
    [
      "json-ld/product-group.json",
      () =>
        buildProductJsonLd(
          fx.productWithVariants,
          "https://shop.example/us/en/products/trail-tee",
        ),
    ],
    [
      "json-ld/product.json",
      () =>
        buildProductJsonLd(
          fx.simpleProduct,
          "https://shop.example/us/en/products/gift-card",
        ),
    ],
    [
      "json-ld/website.json",
      () => buildWebSiteJsonLd(fx.store, "/us/en", "shop.example/"),
    ],
    [
      "json-ld/item-list.json",
      () =>
        buildItemListJsonLd(
          fx.listedProducts.data,
          "/us/en",
          "https://shop.example",
        ),
    ],
    [
      "json-ld/breadcrumb.json",
      () =>
        buildBreadcrumbJsonLd(
          fx.category,
          "/us/en",
          "https://shop.example",
          fx.simpleProduct,
        ),
    ],
    [
      "json-ld/organization.json",
      () => buildOrganizationJsonLd(fx.store, "https://shop.example"),
    ],
    [
      "json-ld/organization-no-store-url.json",
      () => buildOrganizationJsonLd(fx.store),
    ],
  ])("%s is unchanged", (name, build) => {
    expect(json(build())).toBe(goldenJson(name));
  });
});

describe("Markdown output", () => {
  const productPage = "https://shop.example/us/en/products/trail-tee";
  const categoryPage = "https://shop.example/us/en/c/men/t-shirts";
  const collectionPage = "https://shop.example/us/en/collections/summer-sale";
  const collectionsPage = "https://shop.example/us/en/collections";
  const productsPage = "https://shop.example/us/en/products";

  it.each([
    [
      "markdown/product.md",
      () =>
        buildProductMarkdown(fx.productWithVariants, {
          pageUrl: productPage,
          urlFor,
        }),
    ],
    [
      "markdown/product-variant.md",
      () =>
        buildProductMarkdown(fx.productWithVariants, {
          pageUrl: productPage,
          urlFor,
          variantId: "variant_l",
        }),
    ],
    [
      "markdown/product-simple.md",
      () =>
        buildProductMarkdown(fx.simpleProduct, {
          pageUrl: "https://shop.example/us/en/products/gift-card",
          urlFor,
        }),
    ],
    [
      "markdown/category.md",
      () =>
        buildCategoryMarkdown(fx.category, fx.listedProducts, {
          pageUrl: categoryPage,
          urlFor,
          pagination: pagination(2, categoryPage),
        }),
    ],
    [
      "markdown/category-past-end.md",
      () =>
        buildCategoryMarkdown(fx.category, fx.emptyProducts, {
          pageUrl: categoryPage,
          urlFor,
          pagination: pagination(4, categoryPage),
        }),
    ],
    [
      "markdown/collection.md",
      () =>
        buildCollectionMarkdown(fx.collection, fx.listedProducts, {
          pageUrl: collectionPage,
          urlFor,
          pagination: pagination(1, collectionPage),
        }),
    ],
    [
      "markdown/collections.md",
      () =>
        buildCollectionsIndexMarkdown(fx.collections, {
          pageUrl: collectionsPage,
          urlFor,
          pagination: pagination(1, collectionsPage),
        }),
    ],
    [
      "markdown/products.md",
      () =>
        buildProductListingMarkdown(
          { kind: "all", products: fx.listedProducts },
          {
            pageUrl: productsPage,
            urlFor,
            pagination: pagination(3, productsPage),
          },
        ),
    ],
    [
      "markdown/products-search.md",
      () =>
        buildProductListingMarkdown(
          {
            kind: "search",
            query: "linen [shirt]",
            products: fx.emptyProducts,
          },
          {
            pageUrl: `${productsPage}?q=linen`,
            urlFor,
            pagination: pagination(1, productsPage),
          },
        ),
    ],
    [
      "markdown/products-too-long.md",
      () =>
        buildProductListingMarkdown(
          { kind: "too-long", maxLength: 100 },
          {
            pageUrl: productsPage,
            urlFor,
            pagination: pagination(1, productsPage),
          },
        ),
    ],
    [
      "markdown/policy.md",
      () =>
        buildPolicyMarkdown(fx.policy, {
          pageUrl: "https://shop.example/us/en/policies/returns",
        }),
    ],
    [
      "markdown/policy-empty.md",
      () =>
        buildPolicyMarkdown(
          {
            name: "Privacy",
            body: null,
            body_html: null,
            updated_at: "not a date",
          } as unknown as typeof fx.policy,
          { pageUrl: "/us/en/policies/privacy" },
        ),
    ],
  ])("%s is unchanged", (name, build) => {
    expect(build()).toBe(golden(name));
  });
});

describe("llms.txt output", () => {
  it("is unchanged for a store with markets, categories and policies", () => {
    expect(
      buildLlmsTxt({
        store: fx.store,
        homeUrl: "https://shop.example/us/en",
        marketplace: true,
        agentEndpoints: true,
        categories: [
          { name: "Men [Sale]", permalink: "men" },
          { name: "Women", permalink: "women" },
        ],
        policies: [{ name: "Returns", slug: "returns" }],
        otherMarkets: [
          {
            name: "Europe",
            homeUrl: "https://shop.example/de/de",
            countries: ["DE", "AT"],
            locales: ["de", "en"],
            currency: "EUR",
          },
          {
            name: "Nowhere",
            homeUrl: "https://shop.example/xx/zz",
            countries: ["XX" as never],
            locales: ["zz" as never],
            currency: null,
          },
        ],
        sitemapUrls: [
          "https://shop.example/sitemap/0.xml",
          "https://shop.example/sitemap/1.xml",
        ],
      }),
    ).toBe(golden("llms.txt"));
  });

  it("is unchanged for a store the API could not describe", () => {
    expect(
      buildLlmsTxt({
        store: { name: "Acme", meta_description: null },
        homeUrl: "/us/en",
        marketplace: false,
        agentEndpoints: true,
        categories: [],
        policies: [],
        otherMarkets: [],
        sitemapUrls: ["/sitemap.xml"],
      }),
    ).toBe(golden("llms-minimal.txt"));
  });
});

// The routes the storefront derives from `fx.markets`: North America in
// English and German for the US and Canada, Europe in German for Germany.
function target(marketId: string, country: string, locale: string) {
  return { marketId, country, locale };
}
const TARGETS = [
  target("market_us", "us", "en"),
  target("market_us", "us", "de"),
  target("market_us", "ca", "en"),
  target("market_us", "ca", "de"),
  target("market_eu", "de", "de"),
];

function cluster(country: string, locale: string): HreflangCluster {
  const current = TARGETS.find(
    (t) => t.country === country && t.locale === locale,
  );
  if (!current) throw new Error(`No route ${country}/${locale}`);
  return {
    targets: TARGETS,
    current,
    xDefault: TARGETS[0],
    contentDefaultLocale: "en",
    marketDefaultLocales: new Map([
      ["market_us", "en"],
      ["market_eu", "de"],
    ]),
  };
}

/** A record as the Store API returns it in German, else the English one. */
function localized<T extends { name: string }>(
  record: T,
  locale: string,
  key: "slug" | "permalink",
): T {
  if (locale !== "de") return record;
  const value = (record as Record<string, unknown>)[key];
  return { ...record, name: `${record.name} DE`, [key]: `${value}-de` };
}

const STORE_URL = "https://shop.example";

async function listingLanguages(country: string, locale: string, path: string) {
  return (
    await buildLocalizedAlternates({
      storeUrl: STORE_URL,
      country,
      locale,
      path,
      hreflangLocale: locale,
      cluster: cluster(country, locale),
    })
  ).languages;
}

/** The social image URL the storefront app gives: Next.js's image optimizer. */
const nextImage = (src: string) =>
  `${STORE_URL}/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`;

/**
 * A product page's metadata as the storefront builds it, at `country` and
 * `locale` for `product` as the Store API returned it there.
 */
async function productPageMetadata(
  product: typeof fx.productWithVariants,
  country: string,
  locale: string,
) {
  const alternates = await buildLocalizedAlternates({
    storeUrl: STORE_URL,
    country,
    locale,
    path: `/products/${product.slug}`,
    hreflangLocale: locale,
    cluster: cluster(country, locale),
    currentResourceFingerprint: productTranslationFingerprint(product),
    resolvePath: async (t: HreflangTarget) => {
      const record = localized(product, t.locale, "slug");
      return {
        path: `/products/${record.slug}`,
        fingerprint: productTranslationFingerprint(record),
      };
    },
  });
  return buildProductMetadata(product, {
    storeUrl: STORE_URL,
    country,
    locale,
    alternates,
    socialImageUrl: nextImage,
  });
}

describe("metadata output", () => {
  it.each([
    ["metadata/product.json", fx.productWithVariants, "us", "en"],
    ["metadata/product-simple.json", fx.simpleProduct, "us", "en"],
    // Germany's German record is the English fallback, so the page points
    // its canonical at the English one and leaves de-DE out of hreflang.
    ["metadata/product-de.json", fx.productWithVariants, "de", "de"],
  ])("%s is unchanged", async (name, product, country, locale) => {
    expect(json(await productPageMetadata(product, country, locale))).toBe(
      goldenJson(name),
    );
  });

  it("is unchanged for a category page", async () => {
    const category = fx.category;
    const alternates = await buildLocalizedAlternates({
      storeUrl: STORE_URL,
      country: "ca",
      locale: "en",
      path: `/c/${category.permalink}`,
      hreflangLocale: "en",
      cluster: cluster("ca", "en"),
      currentResourceFingerprint: categoryTranslationFingerprint(category),
      resolvePath: async (t: HreflangTarget) => {
        const record = localized(category, t.locale, "permalink");
        return {
          path: `/c/${record.permalink}`,
          fingerprint: categoryTranslationFingerprint(record),
        };
      },
    });
    expect(
      json(
        buildCategoryMetadata(category, {
          storeUrl: STORE_URL,
          country: "ca",
          locale: "en",
          alternates,
        }),
      ),
    ).toBe(goldenJson("metadata/category.json"));
  });

  it("is unchanged for a collection page in a translated language", async () => {
    const collection = localized(fx.collection, "de", "permalink");
    const alternates = await buildLocalizedAlternates({
      storeUrl: STORE_URL,
      country: "us",
      locale: "de",
      path: `/collections/${collection.permalink}`,
      hreflangLocale: "de",
      cluster: cluster("us", "de"),
      currentResourceFingerprint: collectionTranslationFingerprint(collection),
      resolvePath: async (t: HreflangTarget) => {
        const record = localized(fx.collection, t.locale, "permalink");
        return {
          path: `/collections/${record.permalink}`,
          fingerprint: collectionTranslationFingerprint(record),
        };
      },
    });
    expect(
      json(
        buildCollectionMetadata(collection, {
          storeUrl: STORE_URL,
          country: "us",
          locale: "de",
          alternates,
          fallbackDescription:
            'collections.metaDescription{"name":"Summer Sale DE"}',
        }),
      ),
    ).toBe(goldenJson("metadata/collection.json"));
  });

  it("is unchanged for a collection page without a store URL", () => {
    expect(
      json(
        buildCollectionMetadata(fx.collection, {
          country: "us",
          locale: "en",
          fallbackDescription: "unused",
        }),
      ),
    ).toBe(goldenJson("metadata/collection-no-store-url.json"));
  });

  it.each([
    [1, "metadata/collections.json"],
    [3, "metadata/collections-page-3.json"],
  ])(
    "is unchanged for page %i of the collections index",
    async (page, name) => {
      expect(
        json(
          buildCollectionsMetadata({
            storeUrl: STORE_URL,
            country: "us",
            locale: "en",
            languages: await listingLanguages(
              "us",
              "en",
              collectionsIndexPath(page),
            ),
            page,
            title: "collections.title",
            description: "collections.directoryMetaDescription",
          }),
        ),
      ).toBe(goldenJson(name));
    },
  );

  it("is unchanged for the product listing and categories index", async () => {
    const location = { storeUrl: STORE_URL, country: "us", locale: "en" };
    expect(
      json(
        buildProductsMetadata({
          ...location,
          languages: await listingLanguages("us", "en", "/products"),
        }),
      ),
    ).toBe(goldenJson("metadata/products.json"));
    expect(
      json(
        buildCategoriesMetadata({
          ...location,
          languages: await listingLanguages("us", "en", "/c"),
        }),
      ),
    ).toBe(goldenJson("metadata/categories.json"));
  });

  it("is unchanged for the home page", async () => {
    expect(
      json(
        buildHomeMetadata({
          storeUrl: STORE_URL,
          country: "de",
          locale: "de",
          languages: await listingLanguages("de", "de", ""),
          seoTitle: "Acme — Outdoor gear",
          description: "<p>Outdoor gear\nfor everyone.</p>",
          socialImage: "/social-image.webp",
        }),
      ),
    ).toBe(goldenJson("metadata/home.json"));
  });

  it("is unchanged for the store", () => {
    expect(
      json(
        buildStoreMetadata(fx.store, {
          storeUrl: STORE_URL,
          locale: "en-us",
          seoTitle: "Acme — Outdoor gear",
          description: "<p>Outdoor gear\nfor everyone.</p>",
          socialImage: "/social-image.webp",
          twitterSite: twitterHandle(fx.store.twitter),
        }),
      ),
    ).toBe(goldenJson("metadata/store.json"));
  });

  it("is unchanged for a product without a store URL", () => {
    expect(
      json(
        buildProductMetadata(fx.productWithVariants, {
          country: "us",
          locale: "en",
        }),
      ),
    ).toBe(goldenJson("metadata/product-no-store-url.json"));
  });

  it("is unchanged for the store without a store URL", () => {
    expect(
      json(
        buildStoreMetadata(fx.store, {
          locale: "en",
          seoTitle: "Acme — Outdoor gear",
          description: "<p>Outdoor gear\nfor everyone.</p>",
          socialImage: "/social-image.webp",
          twitterSite: twitterHandle(fx.store.twitter),
        }),
      ),
    ).toBe(goldenJson("metadata/store-no-store-url.json"));
  });
});
