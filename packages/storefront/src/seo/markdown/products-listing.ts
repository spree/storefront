import type { PaginatedResponse } from "@spree/sdk";
import { SEARCH_QUERY_PARAM } from "../url";
import {
  type ListedProduct,
  type ListingPagination,
  listingPageLines,
  PRODUCT_NOUN,
  productListLine,
} from "./listing";
import type { MarkdownPageContext } from "./pages";
import { codeSpan, escapeLinkUrl, inlineText } from "./text";

/** What the product listing shows: every product, a search, or neither. */
export type ProductListing =
  | { kind: "all"; products: PaginatedResponse<ListedProduct> }
  | {
      kind: "search";
      query: string;
      products: PaginatedResponse<ListedProduct>;
    }
  /**
   * Input longer than `maxLength` characters is not search terms, so nothing
   * was searched.
   */
  | { kind: "too-long"; maxLength: number };

/**
 * The product listing as Markdown: every product, or the results of a search
 * when `?q=` holds terms, one page at a time at guest prices.
 */
export function buildProductListingMarkdown(
  listing: ProductListing,
  {
    pageUrl,
    urlFor,
    pagination,
  }: MarkdownPageContext & { pagination: ListingPagination },
): string {
  const query = SEARCH_QUERY_PARAM;
  const title =
    listing.kind === "all"
      ? "All products"
      : listing.kind === "search"
        ? `Search results for ${inlineText(listing.query)}`
        : "Search results";

  const body =
    listing.kind === "too-long"
      ? [
          `The search terms are longer than ${listing.maxLength} characters, so nothing was searched.`,
        ]
      : listingPageLines(listing.products, {
          pagination,
          noun: PRODUCT_NOUN,
          empty:
            listing.kind === "search"
              ? "No products match this search."
              : "This store has no products.",
          line: (product) => productListLine(product, urlFor),
        });

  const lines = [
    `# ${title}`,
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    "",
    ...(listing.kind === "all"
      ? [
          `To search, add the terms to this URL's ${codeSpan(query)} parameter, such as ${codeSpan(`?${query}=linen+shirt`)}.`,
          "",
        ]
      : []),
    "## Products",
    "",
    ...body,
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
