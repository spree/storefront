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
    primary_media: {
      og_image_url: "https://cdn.example/tee-og.jpg",
      original_url: "https://cdn.example/tee.jpg",
      alt: "Trail Tee front",
    },
    price: { amount: "25.00", currency: "USD" },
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

import { generateProductMetadata } from "@/lib/metadata/product";

describe("generateProductMetadata social image", () => {
  beforeEach(() => {
    api.storeUrl = "https://shop.example";
  });

  it("serves the image through Next.js's image optimizer", async () => {
    const metadata = await generateProductMetadata({
      country: "us",
      locale: "en",
      slug: "trail-tee",
    });

    expect(metadata.openGraph?.images).toEqual([
      {
        url: "https://shop.example/_next/image?url=https%3A%2F%2Fcdn.example%2Ftee-og.jpg&w=1200&q=75",
        width: 1200,
        height: 630,
        alt: "Trail Tee front",
      },
    ]);
  });

  it("links the image itself without a store URL", async () => {
    api.storeUrl = undefined;

    const metadata = await generateProductMetadata({
      country: "us",
      locale: "en",
      slug: "trail-tee",
    });

    expect(metadata.openGraph?.images).toEqual([
      { url: "https://cdn.example/tee-og.jpg", alt: "Trail Tee front" },
    ]);
  });
});
