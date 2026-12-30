import { cache } from "react";
import type { Surface } from "@/lib/spree";
import { getCategory } from "./categories";
import { getProduct } from "./products";

/** Expand list used on the product detail page. */
export const PRODUCT_PAGE_EXPAND = [
  "default_variant",
  "variants",
  "media",
  "option_types",
  "custom_fields",
  "categories.ancestors",
];

/** Product page expand on marketplace builds: adds the "Sold by" seller. */
export const MARKETPLACE_PRODUCT_PAGE_EXPAND = [
  ...PRODUCT_PAGE_EXPAND,
  "seller",
];

/**
 * Price breaks for the storefront's product page. Kept apart because they cost
 * Spree extra price lookups, and the other readers of the list above (the
 * wholesale portal, the Markdown pages) don't show them.
 */
export const PRICE_BREAKS_EXPAND = [
  "default_variant.price_breaks",
  "variants.price_breaks",
];

/** Expand list used on the category page and its metadata. */
export const CATEGORY_PAGE_EXPAND = ["ancestors", "children"];

/** Products on each page of a listing (the first is rendered on the server). */
export const LISTING_PAGE_SIZE = 12;

/** Collections on each page of the collections index. */
export const COLLECTIONS_PAGE_SIZE = 24;

/** Slim expand used by generateProductMetadata (needs only the primary image for og:image). */
export const PRODUCT_METADATA_EXPAND = ["primary_media"];

/**
 * Minimal set of Product fields required to render a <ProductCard> and
 * fire listing analytics. Passed via the SDK's `fields` param on listing
 * fetches so Spree returns a narrowed payload — this shrinks the cached
 * entry, the RSC→client serialization, and the streaming HTML size.
 *
 * `categories` is included so `mapProductToGA4Item` can populate the
 * GA4 `item_category` attribute on view_item_list / select_item events.
 */
export const PRODUCT_CARD_FIELDS = [
  "id",
  "name",
  "slug",
  "thumbnail_url",
  "purchasable",
  "default_variant_id",
  "price",
  "original_price",
  "pricing_access",
  "categories",
];

/**
 * Expand for listing cards that show colour swatches: each swatch switches
 * the card to its variant's image and price, and the colours come from the
 * variants' option values. `media` gives the image shown on hover.
 */
export const PRODUCT_CARD_SWATCH_EXPAND = ["variants", "media"];

export const getCachedProduct = cache(
  (slugOrId: string, expand: string[], surface: Surface = "dtc") =>
    getProduct(slugOrId, { expand }, surface),
);

export const getCachedCategory = cache(
  (idOrPermalink: string, expand: string[]) =>
    getCategory(idOrPermalink, { expand }),
);
