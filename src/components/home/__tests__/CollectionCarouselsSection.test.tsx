import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCollections } = vi.hoisted(() => ({ getCollections: vi.fn() }));

vi.mock("@/lib/data/collections", () => ({
  getCollections,
  cachedListCollectionProducts: vi.fn(),
}));
vi.mock("@/lib/spree", () => ({ getLiveAccessToken: async () => undefined }));
vi.mock("@/components/home/FeaturedProductsSection", () => ({
  FeaturedProductsSection: () => <p>Featured products</p>,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/navigation/ForgetPageOnLeave", () => ({
  ForgetPageOnLeave: () => <span data-testid="forget-page" />,
}));

import { CollectionCarouselsSection } from "@/components/home/CollectionCarouselsSection";

async function renderSection() {
  render(
    await CollectionCarouselsSection({
      basePath: "/us/en",
      locale: "en",
      country: "us",
    }),
  );
}

describe("CollectionCarouselsSection", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("forgets the page on leave when collections fail to load", async () => {
    getCollections.mockRejectedValue(new Error("boom"));
    await renderSection();

    expect(screen.getByText("Featured products")).toBeInTheDocument();
    expect(screen.getByTestId("forget-page")).toBeInTheDocument();
  });

  it("keeps the page when the store has no collections", async () => {
    getCollections.mockResolvedValue({ data: [] });
    await renderSection();

    expect(screen.getByText("Featured products")).toBeInTheDocument();
    expect(screen.queryByTestId("forget-page")).not.toBeInTheDocument();
  });
});
