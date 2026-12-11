import type {
  Category,
  CurrencyCode,
  Media,
  PaginatedResponse,
  Price,
  Product,
  Variant,
} from "@spree/sdk";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  codeSpan,
  escapeLinkUrl,
  htmlToMarkdown,
  inlineText,
  isSafeUrl,
  markdownLink,
  plainTextToMarkdown,
} from "@/lib/markdown/text";
import { isOnOffer, productBrand } from "@/lib/seo";
import { initialVariant, strikethroughAmount } from "@/lib/utils/price";

export interface MarkdownPageContext {
  /** The HTML page this document mirrors. */
  pageUrl: string;
  /** Turns a storefront path such as `/products/tee` into a URL in the same market. */
  urlFor: (path: string) => string;
}

function formatPrice(amount: string, currency: CurrencyCode): string {
  return `${amount} ${currency}`;
}

/** The price, with the amount the page strikes through when it is reduced. */
function priceText(
  price: Price | null | undefined,
  originalPrice: Price | null | undefined,
): string | null {
  if (!price?.amount || !price.currency) return null;
  const struck = strikethroughAmount(price, originalPrice);
  const current = formatPrice(price.amount, price.currency);
  return struck
    ? `${current} (was ${formatPrice(struck, price.currency)})`
    : current;
}

function availabilityText(item: {
  in_stock: boolean;
  purchasable: boolean;
}): string {
  return isOnOffer(item) ? "In stock" : "Out of stock";
}

function categoryTrail(category: Category): string {
  return [
    ...(category.ancestors ?? []).filter((ancestor) => !ancestor.is_root),
    category,
  ]
    .map((item) => item.name)
    .join(" / ");
}

function variantLine(variant: Variant): string {
  const options =
    variant.option_values.length > 0
      ? variant.option_values
          .map((value) => `${value.option_type_label}: ${value.label}`)
          .join(", ")
      : variant.options_text;
  const details = [
    priceText(variant.price, variant.original_price),
    variant.sku ? `SKU ${codeSpan(variant.sku)}` : null,
    availabilityText(variant).toLowerCase(),
  ].filter(Boolean);
  return `- ${inlineText(options) || "Default"}: ${details.join(", ")}`;
}

function imageUrls(product: Product): Array<{ url: string; alt: string }> {
  const images = (product.media ?? []).flatMap((media: Media) => {
    const url = media.original_url || media.large_url;
    return url ? [{ url, alt: media.alt || product.name }] : [];
  });
  if (images.length === 0 && product.thumbnail_url) {
    images.push({ url: product.thumbnail_url, alt: product.name });
  }
  return images.filter(({ url }) => isSafeUrl(url));
}

function section(title: string, body: string | string[]): string[] {
  const text = Array.isArray(body) ? body.join("\n") : body;
  return text ? [`## ${title}`, "", text, ""] : [];
}

/**
 * A product page as Markdown for AI agents. Price, SKU and stock follow what
 * the page shows on load (its first variant, see `initialVariant`). With
 * more than one variant, each is listed as the JSON-LD offers are, and the
 * product counts as in stock when any variant can be bought.
 */
export function buildProductMarkdown(
  product: Product,
  { pageUrl, urlFor }: MarkdownPageContext,
): string {
  const variants = (product.variants ?? []).filter(Boolean);
  const hasVariants = variants.length > 0;
  const listVariants = variants.length > 1;
  const selected = initialVariant(product);
  const price = selected?.price ?? product.price;
  const originalPrice = selected?.original_price ?? product.original_price;
  const struck = strikethroughAmount(price, originalPrice);
  const sku = selected?.sku ?? product.default_variant?.sku;
  const stock = hasVariants && !listVariants && selected ? selected : product;
  const brand = productBrand(product);

  const facts = [
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    ...(brand ? [`- Brand: ${inlineText(brand)}`] : []),
    ...(price?.amount && price.currency
      ? [`- Price: ${formatPrice(price.amount, price.currency)}`]
      : []),
    ...(struck && price?.currency
      ? [`- Original price: ${formatPrice(struck, price.currency)}`]
      : []),
    `- Availability: ${availabilityText(stock)}`,
    ...(sku && !listVariants ? [`- SKU: ${codeSpan(sku)}`] : []),
  ];

  const categories = (product.categories ?? []).map(
    (category) =>
      `- ${markdownLink(categoryTrail(category), markdownUrl(urlFor(`/c/${category.permalink}`)))}`,
  );

  const description = product.description_html
    ? htmlToMarkdown(product.description_html)
    : plainTextToMarkdown(product.description ?? "");

  const lines = [
    `# ${inlineText(product.name)}`,
    "",
    ...facts,
    "",
    ...section("Description", description),
    ...section("Variants", listVariants ? variants.map(variantLine) : []),
    ...section("Categories", categories),
    ...section(
      "Images",
      imageUrls(product).map(
        ({ url, alt }) => `- ![${inlineText(alt)}](${escapeLinkUrl(url)})`,
      ),
    ),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * A category page as Markdown: its description, subcategories and the first
 * page of its products, each linked to its own Markdown version.
 */
export function buildCategoryMarkdown(
  category: Category,
  products: PaginatedResponse<
    Pick<Product, "name" | "slug" | "price" | "original_price">
  >,
  { pageUrl, urlFor }: MarkdownPageContext,
): string {
  const subcategories = (category.children ?? []).map(
    (child) =>
      `- ${markdownLink(child.name, markdownUrl(urlFor(`/c/${child.permalink}`)))}`,
  );
  const productLines = products.data.map((product) => {
    const price = priceText(product.price, product.original_price);
    const link = markdownLink(
      product.name,
      markdownUrl(urlFor(`/products/${product.slug}`)),
    );
    return `- ${link}${price ? `: ${price}` : ""}`;
  });
  const { count } = products.meta;

  const lines = [
    `# ${inlineText(category.name)}`,
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    "",
    ...(category.description
      ? [plainTextToMarkdown(category.description), ""]
      : []),
    ...section("Subcategories", subcategories),
    ...section(
      "Products",
      productLines.length > 0
        ? [
            ...(count > productLines.length
              ? [`The first ${productLines.length} of ${count} products.`, ""]
              : []),
            ...productLines,
          ]
        : "No products in this category.",
    ),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
