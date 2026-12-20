import type { PaginatedResponse } from "@spree/sdk";
import {
  type ListedProduct,
  type ListingPagination,
  listingPageLines,
  PRODUCT_NOUN,
  productListLine,
} from "@/lib/markdown/listing";
import type { MarkdownPageContext } from "@/lib/markdown/pages";
import { codeSpan, escapeLinkUrl, inlineText } from "@/lib/markdown/text";
import { LISTING_PARAM_KEYS } from "@/lib/utils/listing-search-params";
import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/utils/quick-search";

/** What the product listing shows: every product, a search, or neither. */
export type ProductListing =
  | { kind: "all"; products: PaginatedResponse<ListedProduct> }
  | {
      kind: "search";
      query: string;
      products: PaginatedResponse<ListedProduct>;
    }
  /** Input too long to be search terms, so nothing was searched. */
  | { kind: "too-long" };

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
  const { query } = LISTING_PARAM_KEYS;
  const title =
    listing.kind === "all"
      ? "All products"
      : listing.kind === "search"
        ? `Search results for ${inlineText(listing.query)}`
        : "Search results";

  const body =
    listing.kind === "too-long"
      ? [
          `The search terms are longer than ${MAX_SEARCH_QUERY_LENGTH} characters, so nothing was searched.`,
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
