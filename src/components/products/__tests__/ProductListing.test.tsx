import { render, screen } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/products/ListingFilterBar", () => ({
  ListingFilterBar: () => null,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/components/navigation/ForgetPageOnLeave", () => ({
  ForgetPageOnLeave: () => <span data-testid="forget-page" />,
}));

import {
  ListingCount,
  ProductListing,
} from "@/components/products/ProductListing";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";

type ListingProps = ComponentProps<typeof ProductListing>;

const fetchProducts = vi.fn();
const fetchFilters = vi.fn();
const props = {
  state: parseListingSearchParams({}),
  basePath: "/us/en",
  locale: "en",
  listId: "all",
  listName: "All",
  fetchProducts,
  fetchFilters,
} as unknown as ListingProps;

/** Renders the async component inside ProductListing's Suspense boundary. */
async function renderListing() {
  const boundary = ProductListing(props) as ReactElement<{
    children: ReactElement<ListingProps>;
  }>;
  const inner = boundary.props.children;
  const Inner = inner.type as (props: ListingProps) => Promise<ReactElement>;
  render(await Inner(inner.props));
}

describe("ProductListing", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchProducts.mockResolvedValue({ data: [], meta: { count: 0, pages: 0 } });
    fetchFilters.mockResolvedValue({ filters: [] });
  });

  it("forgets the page on leave when only the filters fail to load", async () => {
    fetchFilters.mockRejectedValue(new Error("boom"));
    await renderListing();

    expect(screen.getByText("noProductsFound")).toBeInTheDocument();
    expect(screen.getByTestId("forget-page")).toBeInTheDocument();
  });

  it("keeps a page that loaded", async () => {
    await renderListing();

    expect(screen.queryByTestId("forget-page")).not.toBeInTheDocument();
  });

  it("forgets the page on leave when the product count fails to load", async () => {
    fetchProducts.mockRejectedValue(new Error("boom"));
    render((await ListingCount(props)) as ReactElement);

    expect(screen.getByTestId("forget-page")).toBeInTheDocument();
  });
});
