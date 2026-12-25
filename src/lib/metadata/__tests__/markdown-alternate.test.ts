import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  storeUrl: "https://shop.example" as string | undefined,
}));

vi.mock("@/lib/data/cached", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/data/cached")>()),
  getCachedProduct: async () => ({
    id: "prod_1",
    name: "Trail Tee",
    slug: "trail-tee",
    description: null,
    price: { amount: "25.00", currency: "USD" },
  }),
  getCachedCategory: async () => ({
    id: "ctg_1",
    name: "T-Shirts",
    permalink: "men/t-shirts",
    description: "",
  }),
}));
vi.mock("@/lib/data/collections", () => ({
  cachedGetCollection: async () => ({
    id: "coll_1",
    name: "Summer Sale",
    permalink: "summer-sale",
    description: "",
    description_html: "",
    meta_title: null,
    meta_description: null,
    meta_keywords: null,
    image_url: null,
  }),
}));
vi.mock("@/lib/data/store", () => ({
  getStore: async () => ({ name: "Acme", meta_description: "Outdoor gear." }),
  storeSeoTitle: () => "Acme",
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
// Without Markets the alternates fall back to the page's own URL.
vi.mock("@/lib/data/markets", () => ({
  getStorefrontMarkets: async () => {
    throw new Error("down");
  },
}));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => api.storeUrl,
}));

import { generateCategoryMetadata } from "@/lib/metadata/category";
import { generateCollectionMetadata } from "@/lib/metadata/collection";
import { generateCollectionsMetadata } from "@/lib/metadata/collections";
import { generateHomeMetadata } from "@/lib/metadata/home";
import { generateProductMetadata } from "@/lib/metadata/product";
import { generateProductsMetadata } from "@/lib/metadata/products";

describe("Markdown alternate link", () => {
  beforeEach(() => {
    api.storeUrl = "https://shop.example";
  });

  it("points the home page at its Markdown version", async () => {
    const metadata = await generateHomeMetadata({
      country: "us",
      locale: "en",
    });

    expect(metadata.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en.md",
    });
  });

  it("points a product page at its Markdown version", async () => {
    const metadata = await generateProductMetadata({
      country: "us",
      locale: "en",
      slug: "trail-tee",
    });

    expect(metadata.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en/products/trail-tee.md",
    });
  });

  it("points a category page at its Markdown version", async () => {
    const metadata = await generateCategoryMetadata({
      country: "de",
      locale: "de",
      permalink: ["men", "t-shirts"],
    });

    expect(metadata.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/de/de/c/men/t-shirts.md",
    });
  });

  it("points a collection page at its Markdown version", async () => {
    const metadata = await generateCollectionMetadata({
      country: "us",
      locale: "en",
      permalink: "summer-sale",
    });

    expect(metadata.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en/collections/summer-sale.md",
    });
  });

  it("points each page of the collections index at the same page in Markdown", async () => {
    const first = await generateCollectionsMetadata({
      country: "us",
      locale: "en",
      page: 1,
    });
    const third = await generateCollectionsMetadata({
      country: "us",
      locale: "en",
      page: 3,
    });

    expect(first.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en/collections.md",
    });
    expect(third.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en/collections.md?page=3",
    });
  });

  it("points the product listing at its Markdown version", async () => {
    const metadata = await generateProductsMetadata({
      country: "us",
      locale: "en",
    });

    expect(metadata.alternates?.types).toEqual({
      "text/markdown": "https://shop.example/us/en/products.md",
    });
  });

  it("is left out with the other alternates when no store URL is set", async () => {
    api.storeUrl = undefined;

    const metadata = await generateProductMetadata({
      country: "us",
      locale: "en",
      slug: "trail-tee",
    });

    expect(metadata.alternates).toBeUndefined();
  });
});
