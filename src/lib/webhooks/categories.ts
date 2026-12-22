import type { Category } from "@spree/sdk";
import { revalidateTag } from "next/cache";
import { cacheTagSuffix, SURFACES } from "@/lib/spree/surface";

/**
 * Category events that change what the storefront shows: the navigation,
 * category pages and their banners, category product listings and the
 * category filter. The webhook endpoint must be subscribed to these events;
 * storefront sync in Spree Admin subscribes to them for you.
 */
export const CATEGORY_EVENTS = [
  "category.created",
  "category.updated",
  "category.deleted",
  "category.published",
  "category.unpublished",
  "product_category.created",
  "product_category.deleted",
] as const;

export type CategoryEvent = (typeof CATEGORY_EVENTS)[number];

/** A category that left the channel must not be served on the next request. */
const EXPIRE_NOW = { expire: 0 };

/**
 * Product pages show their categories as breadcrumbs, and the payloads carry
 * no product slug to target one page, so every product list and page goes,
 * with the filters that list categories.
 */
const productTags = () =>
  SURFACES.flatMap((surface) => {
    const suffix = cacheTagSuffix(surface);
    return [`products${suffix}`, `product-filters${suffix}`];
  });

/**
 * A category was created, changed, deleted, published or unpublished: expire
 * the category lists (navigation, sitemap), every cached category page and
 * banner, the category's products, and product pages and filters.
 */
export async function handleCategoryChanged(event: {
  data: Pick<Category, "id">;
}): Promise<void> {
  for (const tag of [
    "categories",
    "category",
    "category-banner",
    `category-products:${event.data.id}`,
    ...productTags(),
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}

/**
 * A product joined or left a category: expire the category's products, and
 * product pages and filters.
 */
export async function handleCategoryProductsChanged(event: {
  data: { category_id: string };
}): Promise<void> {
  for (const tag of [
    `category-products:${event.data.category_id}`,
    ...productTags(),
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}
