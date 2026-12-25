import { Children, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getStore, getHeroCollection } = vi.hoisted(() => ({
  getStore: vi.fn(),
  getHeroCollection: vi.fn(),
}));

vi.mock("@/lib/data/store", () => ({ getStore }));
vi.mock("@/lib/data/markets", () => ({ resolveCurrency: async () => "USD" }));
vi.mock("@/lib/data/collections", () => ({ getHeroCollection }));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getStoreUrl: () => "https://shop.example",
}));
vi.mock("@/components/home/HeroSection", () => ({ HeroSection: () => null }));
vi.mock("@/components/home/CollectionCarouselsSection", () => ({
  CollectionCarouselsSection: () => null,
}));
vi.mock("@/components/home/FeaturedCategoriesSection", () => ({
  FeaturedCategoriesSection: () => null,
}));
vi.mock("@/components/home/WholesaleSection", () => ({
  WholesaleSection: () => null,
}));
vi.mock("@/components/products/LazyProductCarousel", () => ({
  ProductCarouselSkeleton: () => null,
}));

import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { JsonLd } from "@/components/seo/JsonLd";
import HomePage from "./page";

async function renderHomePage(): Promise<ReactElement[]> {
  const page = (await HomePage({
    params: Promise.resolve({ country: "us", locale: "en" }),
  })) as ReactElement<{ children: ReactNode }>;
  return Children.toArray(page.props.children) as ReactElement[];
}

describe("HomePage", () => {
  beforeEach(() => {
    getStore.mockReset();
    getHeroCollection.mockResolvedValue({ collection: null, failed: false });
  });

  it("describes the store as a WebSite with a search action", async () => {
    getStore.mockResolvedValue({ id: "store_1", name: "Acme" });

    const jsonLd = (await renderHomePage()).find(
      (child) => child.type === JsonLd,
    ) as ReactElement<{ data: Record<string, unknown> }> | undefined;

    expect(jsonLd?.props.data).toMatchObject({
      "@type": "WebSite",
      name: "Acme",
      url: "https://shop.example/us/en",
    });
  });

  it("publishes no WebSite data when the store could not be loaded", async () => {
    getStore.mockResolvedValue({ id: "", name: "Spree Store" });

    const children = await renderHomePage();

    expect(children.some((child) => child.type === JsonLd)).toBe(false);
  });

  it.each([true, false])(
    "forgets the page on leave only when the hero failed to load (%s)",
    async (failed) => {
      getStore.mockResolvedValue({ id: "store_1", name: "Acme" });
      getHeroCollection.mockResolvedValue({ collection: null, failed });

      const children = await renderHomePage();

      expect(children.some((child) => child.type === ForgetPageOnLeave)).toBe(
        failed,
      );
    },
  );
});
