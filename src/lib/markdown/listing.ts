import type { PaginatedResponse, Price, Product } from "@spree/sdk";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { markdownLink } from "@/lib/markdown/text";
import { strikethroughAmount } from "@/lib/utils/price";

/** The product fields a listing line reads: those of a product card. */
export type ListedProduct = Pick<
  Product,
  "name" | "slug" | "price" | "original_price"
>;

/** Where a paginated listing is and how to reach its other pages. */
export interface ListingPagination {
  /** The page being shown, from `?page=` (1 without it). */
  page: number;
  /** The Markdown URL of another page of the same listing. */
  pageUrl: (page: number) => string;
}

/** What the listing holds, for sentences such as "Page 2 of 3 (30 products)". */
export interface ListingNoun {
  one: string;
  other: string;
}

export const PRODUCT_NOUN: ListingNoun = { one: "product", other: "products" };

function countText(count: number, noun: ListingNoun): string {
  return `${count} ${count === 1 ? noun.one : noun.other}`;
}

function listedPrice(
  price: Price | null | undefined,
  originalPrice: Price | null | undefined,
): string | null {
  if (!price?.amount || !price.currency) return null;
  const struck = strikethroughAmount(price, originalPrice);
  const current = `${price.amount} ${price.currency}`;
  return struck ? `${current} (was ${struck} ${price.currency})` : current;
}

/** A product as a list item linked to its Markdown page, with its price. */
export function productListLine(
  product: ListedProduct,
  urlFor: (path: string) => string,
): string {
  const price = listedPrice(product.price, product.original_price);
  const link = markdownLink(
    product.name,
    markdownUrl(urlFor(`/products/${product.slug}`)),
  );
  return `- ${link}${price ? `: ${price}` : ""}`;
}

/**
 * The body of one page of a listing: where it stands among the pages, its
 * items, and links to the previous and next pages' Markdown. A page past
 * the last says so and links back to the first, as the paginated HTML
 * collections index does. Every page uses the same `?page=` parameter.
 */
export function listingPageLines<T>(
  response: PaginatedResponse<T>,
  {
    pagination: { page, pageUrl },
    noun,
    empty,
    line,
  }: {
    pagination: ListingPagination;
    noun: ListingNoun;
    /** Shown when the listing has nothing at all. */
    empty: string;
    line: (item: T) => string;
  },
): string[] {
  const { count, pages } = response.meta;
  if (response.data.length === 0) {
    if (count === 0 || page <= 1) return [empty];
    return [
      `Page ${page} is past the end of this listing: it has ${countText(pages, { one: "page", other: "pages" })} (${countText(count, noun)}).`,
      "",
      `- ${markdownLink("First page", pageUrl(1))}`,
    ];
  }

  const navigation = [
    ...(page > 1
      ? [`- ${markdownLink("Previous page", pageUrl(page - 1))}`]
      : []),
    ...(page < pages
      ? [`- ${markdownLink("Next page", pageUrl(page + 1))}`]
      : []),
  ];
  return [
    pages > 1
      ? `Page ${page} of ${pages} (${countText(count, noun)}).`
      : `${countText(count, noun)}.`,
    "",
    ...response.data.map(line),
    ...(navigation.length > 0 ? ["", ...navigation] : []),
  ];
}
