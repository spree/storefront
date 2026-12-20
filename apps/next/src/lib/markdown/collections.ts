import type { Collection, PaginatedResponse } from "@spree/sdk";
import {
  type ListedProduct,
  type ListingPagination,
  listingPageLines,
  PRODUCT_NOUN,
  productListLine,
} from "@/lib/markdown/listing";
import type { MarkdownPageContext } from "@/lib/markdown/pages";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  escapeLinkUrl,
  htmlToMarkdown,
  inlineText,
  markdownLink,
  plainTextToMarkdown,
} from "@/lib/markdown/text";

type ListingPageContext = MarkdownPageContext & {
  pagination: ListingPagination;
};

/**
 * The collections index as Markdown: one page of collections, in the order
 * the merchant arranged them, each linked to its own Markdown version.
 */
export function buildCollectionsIndexMarkdown(
  collections: PaginatedResponse<
    Pick<Collection, "name" | "permalink" | "description">
  >,
  { pageUrl, urlFor, pagination }: ListingPageContext,
): string {
  const lines = [
    "# Collections",
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    "",
    ...listingPageLines(collections, {
      pagination,
      noun: { one: "collection", other: "collections" },
      empty: "This store has no collections.",
      line: (collection) => {
        const link = markdownLink(
          collection.name,
          markdownUrl(urlFor(`/collections/${collection.permalink}`)),
        );
        const description = inlineText(collection.description ?? "");
        return `- ${link}${description ? `: ${description}` : ""}`;
      },
    }),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * A collection page as Markdown: its description and one page of its
 * products, in the collection's own order, at guest prices.
 */
export function buildCollectionMarkdown(
  collection: Pick<Collection, "name" | "description" | "description_html">,
  products: PaginatedResponse<ListedProduct>,
  { pageUrl, urlFor, pagination }: ListingPageContext,
): string {
  const description = collection.description_html
    ? htmlToMarkdown(collection.description_html)
    : plainTextToMarkdown(collection.description ?? "");

  const lines = [
    `# ${inlineText(collection.name)}`,
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    "",
    ...(description ? [description, ""] : []),
    "## Products",
    "",
    ...listingPageLines(products, {
      pagination,
      noun: PRODUCT_NOUN,
      empty: "No products in this collection.",
      line: (product) => productListLine(product, urlFor),
    }),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
