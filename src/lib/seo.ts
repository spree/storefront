import type {
  Category,
  Media,
  Price,
  Product,
  Store,
  Variant,
} from "@spree/sdk";
import { ensureProtocol, getStoreUrl } from "@/lib/store";
import { LISTING_PARAM_KEYS } from "@/lib/utils/listing-search-params";
import { initialVariant, strikethroughAmount } from "@/lib/utils/price";

/**
 * Default social image path (stored in public/).
 * Replace public/social-image.png with your own 1200x630 OG image.
 */
export const SOCIAL_IMAGE_PATH = "/social-image.webp";

/**
 * Build a full canonical URL from a store URL and a relative path.
 */
export function buildCanonicalUrl(storeUrl: string, path: string): string {
  const base = ensureProtocol(storeUrl).replace(/\/$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

/**
 * Strip HTML tags from a string.
 */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

/** Custom field types whose value is plain text. */
const TEXT_FIELD_TYPES = new Set(["short_text", "long_text"]);

/**
 * The product's brand: the text of its custom field whose key is `brand`
 * in any namespace (`custom.brand`, `details.brand`), preferring
 * `custom.brand`. Null unless that value is non-blank plain text.
 */
export function productBrand(
  product: Pick<Product, "custom_fields">,
): string | null {
  const brands = (product.custom_fields ?? []).flatMap((field) => {
    const value =
      field.key.split(".").pop() === "brand" &&
      TEXT_FIELD_TYPES.has(field.field_type) &&
      typeof field.value === "string"
        ? field.value.trim()
        : "";
    return value ? [{ key: field.key, value }] : [];
  });
  return (
    (brands.find(({ key }) => key === "custom.brand") ?? brands[0])?.value ??
    null
  );
}

/** The query parameter that preselects a variant on the product page. */
export const VARIANT_SEARCH_PARAM = "variant";

/**
 * A link to the product page with one variant preselected. The canonical URL
 * stays the product URL without it.
 */
export function variantUrl(productUrl: string, variantId: string): string {
  return `${productUrl}?${VARIANT_SEARCH_PARAM}=${encodeURIComponent(variantId)}`;
}

/** A variant's options as the page names them, such as `Size: S, Color: Red`. */
export function variantOptionsText(
  variant: Pick<Variant, "option_values" | "options_text">,
): string {
  return variant.option_values.length > 0
    ? variant.option_values
        .map((value) => `${value.option_type_label}: ${value.label}`)
        .join(", ")
    : variant.options_text;
}

/**
 * The barcode when it is a well-formed GTIN: 8, 12, 13 or 14 digits whose
 * last digit is the GS1 check digit. Other barcodes (UPC-E, internal codes)
 * are not GTINs and return null.
 */
export function gtinFromBarcode(
  barcode: string | null | undefined,
): string | null {
  const value = barcode?.trim();
  if (!value || !/^(?:\d{8}|\d{12,14})$/.test(value)) return null;
  // All zeros passes the check digit but is a placeholder, not a product's GTIN.
  if (/^0+$/.test(value)) return null;
  if (isRestrictedCirculation(value)) return null;
  const digits = [...value].map(Number);
  const checkDigit = digits.pop();
  // From the right, the digits before the check digit weigh 3, 1, 3, 1…
  const sum = digits
    .reverse()
    .reduce((total, digit, index) => total + digit * (index % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === checkDigit ? value : null;
}

/**
 * GS1 restricted circulation numbers: in-store codes, such as variable
 * weight items, that pass the check digit but name no product outside the
 * store, so Google rejects them as GTINs. An 8-digit one starts with 0 or 2,
 * also when padded with zeros to 12, 13 or 14 digits; longer ones start, as
 * a 13-digit number, with 02, 04 or 2.
 */
function isRestrictedCirculation(value: string): boolean {
  // As 14 digits, six leading zeros mark a GTIN-8 (GS1 prefix 00000).
  const gtin14 = value.padStart(14, "0");
  if (gtin14.startsWith("000000")) return /^[02]/.test(gtin14.slice(6));
  return /^(?:0[24]|2)/.test(gtin14.slice(1));
}

/** UN/CEFACT codes for Spree's weight and dimension units. */
const UNIT_CODES: Record<string, string> = {
  g: "GRM",
  kg: "KGM",
  lb: "LBR",
  oz: "ONZ",
  mm: "MMT",
  cm: "CMT",
  in: "INH",
  ft: "FOT",
};

function quantitativeValue(
  value: number | string | null | undefined,
  unit: string | null | undefined,
): Record<string, unknown> | null {
  const number = Number(value);
  const unitCode = unit ? UNIT_CODES[unit] : undefined;
  // Spree stores 0 for a measurement nobody entered.
  if (value == null || !Number.isFinite(number) || number <= 0 || !unitCode) {
    return null;
  }
  return { "@type": "QuantitativeValue", value: number, unitCode };
}

/** A variant's barcode as a GTIN, and its weight and dimensions. */
function variantProperties(variant: Variant | null): Record<string, unknown> {
  if (!variant) return {};
  const properties: Record<string, unknown> = {};
  const gtin = gtinFromBarcode(variant.barcode);
  if (gtin) properties.gtin = gtin;
  const weight = quantitativeValue(variant.weight, variant.weight_unit);
  if (weight) properties.weight = weight;
  for (const dimension of ["height", "width", "depth"] as const) {
    const value = quantitativeValue(
      variant[dimension],
      variant.dimensions_unit,
    );
    if (value) properties[dimension] = value;
  }
  return properties;
}

function imageUrlsOf(media: Media[]): string[] {
  return media
    .map((img) => img.original_url || img.large_url)
    .filter((url): url is string => Boolean(url));
}

/**
 * An Offer at the price the page shows. A reduced price carries the amount
 * the page strikes through as a `StrikethroughPrice`, as Google documents
 * for merchant listings; the active price stays on the Offer itself.
 */
function buildOffer(
  url: string,
  price: Price | null | undefined,
  originalPrice: Price | null | undefined,
  stock: { in_stock: boolean; purchasable: boolean },
): Record<string, unknown> | null {
  const amount = price?.amount;
  const currency = price?.currency;
  // Google rejects merchant-listing offers priced at zero.
  if (!amount || !currency || !(Number(amount) > 0)) return null;
  const struck = strikethroughAmount(price, originalPrice);
  return {
    "@type": "Offer",
    url,
    priceCurrency: currency,
    price: amount,
    ...(struck
      ? {
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            priceType: "https://schema.org/StrikethroughPrice",
            price: struck,
            priceCurrency: currency,
          },
        }
      : {}),
    availability: offerAvailability(stock),
  };
}

/**
 * Build the product's JSON-LD. A product with several variants is a
 * `ProductGroup` whose `hasVariant` lists one `Product` per priced variant,
 * each with its own link (`?variant=<id>`), identifiers, measurements and
 * Offer, following Google's structure for product variants. A product with
 * one variant or none is a plain `Product`, described by the variant the
 * page shows first.
 * https://developers.google.com/search/docs/appearance/structured-data/product-variants
 */
export function buildProductJsonLd(
  product: Product,
  canonicalUrl: string,
): Record<string, unknown> {
  const variants = (product.variants ?? []).filter(Boolean);
  const imageUrls = imageUrlsOf(product.media ?? []);
  // Fall back to thumbnail_url if no media from expand
  if (imageUrls.length === 0 && product.thumbnail_url) {
    imageUrls.push(product.thumbnail_url);
  }
  const brand = productBrand(product);

  const shared: Record<string, unknown> = {
    name: product.name,
    url: canonicalUrl,
    ...(product.description
      ? { description: stripHtml(product.description) }
      : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(imageUrls.length > 0 ? { image: imageUrls } : {}),
  };

  const variantSchemas =
    variants.length > 1
      ? buildVariantProducts(product, variants, canonicalUrl, imageUrls)
      : [];
  if (variantSchemas.length > 0) {
    // Only the properties the listed variants actually carry.
    const variesBy = VARIANT_PROPERTIES.filter((property) =>
      variantSchemas.some((schema) => property in schema),
    ).map((property) => `https://schema.org/${property}`);
    return {
      "@context": "https://schema.org",
      "@type": "ProductGroup",
      ...shared,
      productGroupID: product.id,
      ...(variesBy.length > 0 ? { variesBy } : {}),
      hasVariant: variantSchemas,
    };
  }

  const selected = initialVariant(product);
  const sku = selected?.sku ?? product.default_variant?.sku;
  const offer = buildOffer(
    canonicalUrl,
    selected?.price ?? product.price,
    selected?.original_price ?? product.original_price,
    // With variants the page reads stock from the one it shows.
    variants.length > 0 && selected ? selected : product,
  );
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    ...shared,
    ...(sku ? { sku } : {}),
    ...variantProperties(selected),
    ...(offer ? { offers: offer } : {}),
  };
}

/** Matches the product page: stock that cannot be bought is not on offer. */
export function isOnOffer(item: {
  in_stock: boolean;
  purchasable: boolean;
}): boolean {
  return item.in_stock && item.purchasable;
}

function offerAvailability(item: {
  in_stock: boolean;
  purchasable: boolean;
}): string {
  return isOnOffer(item)
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";
}

/**
 * The schema.org property an option type names, for `variesBy` and the
 * variant's own value. Option types with other names have no such property
 * and are left to the variant's name.
 */
const VARIANT_PROPERTIES = ["color", "size", "material", "pattern"] as const;

function variantProperty(optionTypeName: string): string | null {
  const name = optionTypeName.trim().toLowerCase();
  if (name === "color" || name === "colour") return "color";
  if (name === "size" || name === "material" || name === "pattern") {
    return name;
  }
  return null;
}

/**
 * One `Product` per priced variant, so each option's identifiers, stock and
 * price are described. Variants without an Offer (unpriced, or free: see
 * `buildOffer`) are left out.
 */
function buildVariantProducts(
  product: Product,
  variants: Variant[],
  canonicalUrl: string,
  productImages: string[],
): Array<Record<string, unknown>> {
  return variants.flatMap((variant) => {
    const url = variantUrl(canonicalUrl, variant.id);
    const offer = buildOffer(
      url,
      variant.price,
      variant.original_price,
      variant,
    );
    if (!offer) return [];

    const options = variantOptionsText(variant);
    const ownImages = imageUrlsOf(
      (product.media ?? []).filter((media) =>
        media.variant_ids?.includes(variant.id),
      ),
    );
    const images =
      ownImages.length > 0
        ? ownImages
        : variant.thumbnail_url
          ? [variant.thumbnail_url]
          : productImages;
    // Two option types naming one property ("Color", "Colour"): the first wins.
    const optionProperties: Record<string, string> = {};
    for (const value of variant.option_values) {
      const property = variantProperty(value.option_type_name);
      if (property && !(property in optionProperties)) {
        optionProperties[property] = value.label;
      }
    }

    return [
      {
        "@type": "Product",
        name: options ? `${product.name} (${options})` : product.name,
        url,
        ...(variant.sku ? { sku: variant.sku } : {}),
        ...(images.length > 0 ? { image: images } : {}),
        ...optionProperties,
        ...variantProperties(variant),
        offers: offer,
      },
    ];
  });
}

/**
 * Build JSON-LD WebSite schema with a SearchAction pointing at the product
 * listing's search, for the home page.
 * https://schema.org/WebSite
 */
export function buildWebSiteJsonLd(
  store: Pick<Store, "name">,
  basePath: string,
  storeUrl: string,
): Record<string, unknown> {
  const homeUrl = buildCanonicalUrl(storeUrl, basePath);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: store.name,
    url: homeUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${homeUrl}/products?${LISTING_PARAM_KEYS.query}={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Build JSON-LD ItemList schema for the products shown on a listing page.
 * https://schema.org/ItemList
 */
export function buildItemListJsonLd(
  products: Array<Pick<Product, "name" | "slug">>,
  basePath: string,
  storeUrl: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: buildCanonicalUrl(storeUrl, `${basePath}/products/${product.slug}`),
      name: product.name,
    })),
  };
}

/**
 * Build JSON-LD BreadcrumbList schema from a category with ancestors.
 * https://schema.org/BreadcrumbList
 */
export function buildBreadcrumbJsonLd(
  category: Category,
  basePath: string,
  storeUrl: string,
  product?: { name: string; slug: string },
): Record<string, unknown> {
  const items: Array<{ name: string; url: string }> = [
    { name: "Home", url: buildCanonicalUrl(storeUrl, basePath) },
  ];

  if (category.ancestors) {
    for (const ancestor of category.ancestors) {
      if (!ancestor.is_root) {
        items.push({
          name: ancestor.name,
          url: buildCanonicalUrl(
            storeUrl,
            `${basePath}/c/${ancestor.permalink}`,
          ),
        });
      }
    }
  }

  items.push({
    name: category.name,
    url: buildCanonicalUrl(storeUrl, `${basePath}/c/${category.permalink}`),
  });

  if (product) {
    items.push({
      name: product.name,
      url: buildCanonicalUrl(storeUrl, `${basePath}/products/${product.slug}`),
    });
  }

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** A profile handle as merchants type it, with or without a leading `@`. */
const PROFILE_HANDLE = /^@?([\w.-]+)$/;

/** An X (Twitter) username: 1–15 letters, digits or underscores. */
const TWITTER_USERNAME = /^\w{1,15}$/;

/** A URL that already starts with a scheme (`https://`, `HTTPS://`, `ftp://`). */
const URL_WITH_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;

/**
 * Parse a profile URL typed with or without its protocol (`x.com/acme`).
 * Only http(s) URLs with a path are accepted: a bare domain is not a profile,
 * and a URL with another scheme is dropped rather than rewritten as https.
 */
function parseProfileUrl(value: string): URL | null {
  try {
    const url = new URL(
      URL_WITH_SCHEME.test(value) ? value : `https://${value}`,
    );
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.pathname.length > 1 ? url : null;
  } catch {
    return null;
  }
}

/**
 * A social profile URL from a Store API value, which holds whatever the
 * merchant typed in Spree Admin: a handle (`acme`, `@acme`), a URL without
 * its protocol (`facebook.com/acme`) or a full URL. Anything else is dropped.
 */
export function socialProfileUrl(
  value: string | null | undefined,
  host: string,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (trimmed.includes("/")) return parseProfileUrl(trimmed)?.href ?? null;
  const handle = PROFILE_HANDLE.exec(trimmed)?.[1];
  return handle ? `https://${host}/${handle}` : null;
}

/**
 * The store's X (Twitter) account as an `@handle`, for the `twitter:site`
 * meta tag. Accepts the same handle-or-URL value as `socialProfileUrl`, and
 * returns null when no valid username can be read from it.
 */
export function twitterHandle(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const candidate = trimmed.includes("/")
    ? parseProfileUrl(trimmed)?.pathname.split("/")[1]
    : trimmed;
  const username = candidate?.replace(/^@/, "");
  return username && TWITTER_USERNAME.test(username) ? `@${username}` : null;
}

/**
 * The store's X profile URL for `sameAs`. A bare handle must be a valid X
 * username, the same rule `twitterHandle` applies for `twitter:site`.
 */
function twitterProfileUrl(value: string | null | undefined): string | null {
  if (value?.includes("/")) return socialProfileUrl(value, "x.com");
  const handle = twitterHandle(value);
  return handle ? `https://x.com/${handle.slice(1)}` : null;
}

/**
 * Build JSON-LD Organization schema from the store's name, branding, social
 * accounts and support email (Spree Admin → Settings → Store).
 * https://schema.org/Organization
 */
export function buildOrganizationJsonLd(store: Store): Record<string, unknown> {
  const storeUrl = getStoreUrl();

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: store.name,
    ...(storeUrl ? { url: storeUrl } : {}),
  };

  if (store.logo_url) {
    schema.logo = store.logo_url;
  }

  const sameAs = [
    socialProfileUrl(store.facebook, "facebook.com"),
    twitterProfileUrl(store.twitter),
    socialProfileUrl(store.instagram, "instagram.com"),
  ].filter((url): url is string => url !== null);
  if (sameAs.length > 0) {
    schema.sameAs = sameAs;
  }

  if (store.customer_support_email) {
    schema.contactPoint = {
      "@type": "ContactPoint",
      email: store.customer_support_email,
      contactType: "customer service",
    };
  }

  return schema;
}
