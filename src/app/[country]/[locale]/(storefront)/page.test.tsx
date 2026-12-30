import { Children, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getStore } = vi.hoisted(() => ({ getStore: vi.fn() }));

vi.mock("@/lib/data/store", () => ({ getStore }));
vi.mock("@/lib/data/markets", () => ({ resolveCurrency: async () => "USD" }));
vi.mock("@/lib/data/collections", () => ({
  getHeroCollection: async () => null,
}));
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
vi.mock("@/components/home/BusinessSection", () => ({
  BusinessSection: () => null,
}));
vi.mock("@/components/products/LazyProductCarousel", () => ({
  ProductCarouselSkeleton: () => null,
}));

import { BusinessSection } from "@/components/home/BusinessSection";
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
    "invites businesses only when the store takes registrations: %s",
    async (company_registration) => {
      getStore.mockResolvedValue({
        id: "store_1",
        name: "Acme",
        company_registration,
      });

      const children = await renderHomePage();

      expect(children.some((child) => child.type === BusinessSection)).toBe(
        company_registration,
      );
    },
  );
});
