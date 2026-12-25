import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getProducts } = vi.hoisted(() => ({ getProducts: vi.fn() }));

vi.mock("next/cache", () => ({ navigation: async () => {} }));
vi.mock("@/lib/data/products", () => ({ getProducts }));
vi.mock("@/lib/data/cached", () => ({
  PRODUCT_CARD_FIELDS: [],
  PRODUCT_CARD_SWATCH_EXPAND: [],
}));
vi.mock("@/components/products/ProductCard", () => ({
  ProductCard: () => null,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/navigation/ForgetPageOnLeave", () => ({
  ForgetPageOnLeave: () => <span data-testid="forget-page" />,
}));

import { RelatedProducts } from "./RelatedProducts";

async function renderRelated() {
  render(
    await RelatedProducts({
      basePath: "/us/en",
      categoryId: "ctg_1",
      locale: "en",
      productId: "prod_1",
    }),
  );
}

describe("RelatedProducts", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("forgets the page on leave when the request fails", async () => {
    getProducts.mockRejectedValue(new Error("boom"));
    await renderRelated();

    expect(screen.getByTestId("forget-page")).toBeInTheDocument();
  });

  it("keeps the page when the category has no other products", async () => {
    getProducts.mockResolvedValue({ data: [] });
    await renderRelated();

    expect(screen.queryByTestId("forget-page")).not.toBeInTheDocument();
  });
});
