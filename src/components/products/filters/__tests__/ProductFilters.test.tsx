import type { ProductFiltersResponse } from "@spree/sdk";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar } from "@/components/products/filters/ProductFilters";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

const sorts = ["manual", "price", "-price", "name"].map((id) => ({
  id,
  label: `sort by ${id}`,
}));
const priceRange = {
  id: "price",
  type: "price_range",
  min: 10,
  max: 90,
  currency: "USD",
};

function renderBar(filters: unknown[]) {
  render(
    <FilterBar
      filtersData={
        {
          filters,
          sort_options: sorts,
          default_sort: "manual",
          total_count: 3,
        } as unknown as ProductFiltersResponse
      }
      filtersLoading={false}
      activeFilters={{ optionValues: [], sortBy: "price" }}
      onFilterChange={vi.fn()}
    />,
  );
  return screen.getAllByRole("button", { name: "sort" })[0];
}

describe("FilterBar sorts", () => {
  it("offers price sorts where prices show", async () => {
    const sort = renderBar([priceRange]);

    expect(sort).toHaveTextContent("sort by price");
    fireEvent.click(sort);
    expect(
      await screen.findByRole("menuitemradio", { name: "sort by -price" }),
    ).toBeInTheDocument();
  });

  it("offers none where prices are hidden, even when the URL asks for one", async () => {
    const sort = renderBar([]);

    expect(sort).not.toHaveTextContent("price");
    fireEvent.click(sort);
    expect(
      await screen.findByRole("menuitemradio", { name: "sort by name" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitemradio", { name: /price/ }),
    ).not.toBeInTheDocument();
  });
});
