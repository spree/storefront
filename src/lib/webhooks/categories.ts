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

const productFilterTags = () =>
  SURFACES.map((surface) => `product-filters${cacheTagSuffix(surface)}`);

/**
 * A category was created, changed, deleted, published or unpublished: expire
 * the category lists (navigation, sitemap), every cached category page and
 * banner, the category's products and the filters that list categories.
 */
export async function handleCategoryChanged(event: {
  data: Pick<Category, "id">;
}): Promise<void> {
  for (const tag of [
    "categories",
    "category",
    "category-banner",
    `category-products:${event.data.id}`,
    ...productFilterTags(),
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}

/**
 * A product joined or left a category: expire the category's products, the
 * product's own pages, which list its categories, and the filters.
 */
export async function handleCategoryProductsChanged(event: {
  data: { category_id: string; product_id: string };
}): Promise<void> {
  const { category_id, product_id } = event.data;
  for (const tag of [
    `category-products:${category_id}`,
    ...SURFACES.map(
      (surface) => `product:${product_id}${cacheTagSuffix(surface)}`,
    ),
    ...productFilterTags(),
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}
