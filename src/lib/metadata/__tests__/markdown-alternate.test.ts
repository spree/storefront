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
import { generateProductMetadata } from "@/lib/metadata/product";

describe("Markdown alternate link", () => {
  beforeEach(() => {
    api.storeUrl = "https://shop.example";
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
