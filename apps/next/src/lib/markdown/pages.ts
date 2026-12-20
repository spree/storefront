import type {
  Category,
  CurrencyCode,
  CustomField,
  Media,
  PaginatedResponse,
  Price,
  Product,
  Variant,
} from "@spree/sdk";
import {
  type ListedProduct,
  type ListingPagination,
  listingPageLines,
  PRODUCT_NOUN,
  productListLine,
} from "@/lib/markdown/listing";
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
import {
  isOnOffer,
  productBrand,
  variantOptionsText,
  variantUrl,
} from "@/lib/seo";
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

/**
 * One variant: a link to the page with it preselected, then its id (what
 * cart calls take), price, SKU, barcode and stock.
 */
function variantLine(variant: Variant, pageUrl: string): string {
  const details = [
    `ID ${codeSpan(variant.id)}`,
    priceText(variant.price, variant.original_price),
    variant.sku ? `SKU ${codeSpan(variant.sku)}` : null,
    variant.barcode ? `barcode ${codeSpan(variant.barcode)}` : null,
    availabilityText(variant).toLowerCase(),
  ].filter(Boolean);
  const link = markdownLink(
    variantOptionsText(variant) || "Default",
    variantUrl(pageUrl, variant.id),
  );
  return `- ${link}: ${details.join(", ")}`;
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

/**
 * A custom field as a list item, as the page's Properties list shows it.
 * `display_value` is already plain text (choice labels, Yes or No, rich text
 * without markup); a backend without it falls back to a plain value.
 */
function propertyLine(field: CustomField): string | null {
  const display: unknown = field.display_value;
  const value =
    typeof display === "string" && display.trim()
      ? display
      : typeof field.value === "string" || typeof field.value === "number"
        ? String(field.value)
        : "";
  const text = inlineText(value);
  return text ? `- ${inlineText(field.label)}: ${text}` : null;
}

function section(title: string, body: string | string[]): string[] {
  const text = Array.isArray(body) ? body.join("\n") : body;
  return text ? [`## ${title}`, "", text, ""] : [];
}

/**
 * A product page as Markdown for AI agents. Price, SKU and stock follow what
 * the page shows on load (its first variant, see `initialVariant`). With
 * more than one variant, each is listed with its id and a link that
 * preselects it, as the JSON-LD variants are, and the product counts as in
 * stock when any variant can be bought. Otherwise the variant id the page
 * adds to the cart is given with the product's. A `variantId` from a
 * `?variant=` link makes the headline facts describe that variant, as the
 * page preselects it.
 */
export function buildProductMarkdown(
  product: Product,
  {
    pageUrl,
    urlFor,
    variantId,
  }: MarkdownPageContext & { variantId?: string | null },
): string {
  const variants = (product.variants ?? []).filter(Boolean);
  const hasVariants = variants.length > 0;
  const selected = initialVariant(product, variantId);
  const linked = Boolean(variantId) && selected?.id === variantId;
  // Several variants and none linked: the facts are about the product.
  const listVariants = variants.length > 1;
  const describesOne = !listVariants || linked;
  const price = selected?.price ?? product.price;
  const originalPrice = selected?.original_price ?? product.original_price;
  const struck = strikethroughAmount(price, originalPrice);
  const sku = selected?.sku ?? product.default_variant?.sku;
  const stock = hasVariants && describesOne && selected ? selected : product;
  const brand = productBrand(product);
  const seller = product.seller;

  const facts = [
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    `- Product ID: ${codeSpan(product.id)}`,
    ...(selected && describesOne
      ? [`- Variant ID: ${codeSpan(selected.id)}`]
      : []),
    ...(selected && linked && listVariants
      ? [`- Options: ${inlineText(variantOptionsText(selected) || "Default")}`]
      : []),
    ...(brand ? [`- Brand: ${inlineText(brand)}`] : []),
    ...(seller
      ? [
          `- Sold by: ${markdownLink(seller.name, urlFor(`/sellers/${seller.slug}`))}`,
        ]
      : []),
    ...(price?.amount && price.currency
      ? [`- Price: ${formatPrice(price.amount, price.currency)}`]
      : []),
    ...(struck && price?.currency
      ? [`- Original price: ${formatPrice(struck, price.currency)}`]
      : []),
    `- Availability: ${availabilityText(stock)}`,
    ...(sku && describesOne ? [`- SKU: ${codeSpan(sku)}`] : []),
    ...(selected?.barcode && describesOne
      ? [`- Barcode: ${codeSpan(selected.barcode)}`]
      : []),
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
    ...section(
      "Properties",
      (product.custom_fields ?? []).flatMap((field) => {
        const line = propertyLine(field);
        return line ? [line] : [];
      }),
    ),
    ...section(
      "Variants",
      listVariants
        ? variants.map((variant) => variantLine(variant, pageUrl))
        : [],
    ),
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
 * A category page as Markdown: its description, subcategories and one page
 * of its products, each linked to its own Markdown version, with links to
 * the other pages of products (`?page=`).
 */
export function buildCategoryMarkdown(
  category: Category,
  products: PaginatedResponse<ListedProduct>,
  {
    pageUrl,
    urlFor,
    pagination,
  }: MarkdownPageContext & { pagination: ListingPagination },
): string {
  const subcategories = (category.children ?? []).map(
    (child) =>
      `- ${markdownLink(child.name, markdownUrl(urlFor(`/c/${child.permalink}`)))}`,
  );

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
      listingPageLines(products, {
        pagination,
        noun: PRODUCT_NOUN,
        empty: "No products in this category.",
        line: (product) => productListLine(product, urlFor),
      }),
    ),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
