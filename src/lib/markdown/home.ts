import type { Category, Collection, Store } from "@spree/sdk";
import { customFieldText } from "@/lib/custom-fields";
import { type ListedProduct, productListLine } from "@/lib/markdown/listing";
import type { MarkdownPageContext } from "@/lib/markdown/pages";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  escapeLinkUrl,
  htmlToMarkdown,
  inlineText,
  markdownLink,
  plainTextToMarkdown,
} from "@/lib/markdown/text";

export interface HomeMarkdownData {
  store: Pick<Store, "name" | "meta_description">;
  /** The collection the page's hero features, or null when there is none. */
  hero: Pick<
    Collection,
    "name" | "permalink" | "description" | "custom_fields"
  > | null;
  shelves: Array<{
    collection: Pick<Collection, "name" | "permalink">;
    products: ListedProduct[];
  }>;
  /** Shown when there are no shelves, as on the page. */
  featuredProducts: ListedProduct[];
  categories: Array<Pick<Category, "name" | "permalink">>;
}

/**
 * The home page as Markdown: the store's name and description, the featured
 * collection, the product shelves at guest prices and the featured
 * categories, then links to the full listings and `/llms.txt`.
 */
export function buildHomeMarkdown(
  { store, hero, shelves, featuredProducts, categories }: HomeMarkdownData,
  { pageUrl, urlFor }: MarkdownPageContext,
): string {
  const collectionUrl = (permalink: string) =>
    markdownUrl(urlFor(`/collections/${permalink}`));
  const summary = htmlToMarkdown(store.meta_description ?? "");
  const productLine = (product: ListedProduct) =>
    productListLine(product, urlFor);

  const lines = [
    `# ${inlineText(store.name)}`,
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    "",
    ...(summary ? [summary, ""] : []),
  ];

  if (hero) {
    const headline = customFieldText(hero.custom_fields, "hero_headline");
    const description = plainTextToMarkdown(hero.description ?? "");
    lines.push(
      `## ${inlineText(headline ?? hero.name)}`,
      "",
      ...(description ? [description, ""] : []),
      `- Collection: ${markdownLink(hero.name, collectionUrl(hero.permalink))}`,
      "",
    );
  }

  for (const { collection, products } of shelves) {
    lines.push(
      `## Products in ${inlineText(collection.name)}`,
      "",
      ...products.map(productLine),
      "",
      `- ${markdownLink(`View all of ${collection.name}`, collectionUrl(collection.permalink))}`,
      "",
    );
  }
  if (shelves.length === 0 && featuredProducts.length > 0) {
    lines.push(
      "## Featured products",
      "",
      ...featuredProducts.map(productLine),
      "",
    );
  }

  if (categories.length > 0) {
    lines.push(
      "## Featured categories",
      "",
      ...categories.map(
        ({ name, permalink }) =>
          `- ${markdownLink(name, markdownUrl(urlFor(`/c/${permalink}`)))}`,
      ),
      "",
    );
  }

  lines.push(
    "## More",
    "",
    `- ${markdownLink("All products", markdownUrl(urlFor("/products")))}`,
    `- ${markdownLink("Collections", markdownUrl(urlFor("/collections")))}`,
    // Outside country and language routing, so relative to this URL's host.
    `- ${markdownLink("Store index for AI agents", "/llms.txt")}`,
  );
  return `${lines.join("\n").trimEnd()}\n`;
}
