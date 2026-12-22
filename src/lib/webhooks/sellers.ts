import type { Seller } from "@spree/sdk";
import { revalidateTag } from "next/cache";
import { cacheTagSuffix, SURFACES } from "@/lib/spree/surface";

/**
 * Seller events that change what a marketplace storefront shows: the sellers
 * list, each seller's profile and products, and, when a seller changes, every
 * product listing and page, which show its name, link and availability. The
 * webhook endpoint must be subscribed to these events; storefront sync in
 * Spree Admin subscribes to them for you.
 */
export const SELLER_EVENTS = [
  "seller.created",
  "seller.updated",
  "seller.deleted",
  "seller.approved",
  "seller.suspended",
  "seller.rejected",
] as const;

export type SellerEvent = (typeof SELLER_EVENTS)[number];

/** A suspended seller must not be served on the next request. */
const EXPIRE_NOW = { expire: 0 };

function sellerTags({ id, slug }: Pick<Seller, "id" | "slug">): string[] {
  return [
    "sellers",
    `seller:${id}`,
    ...(slug ? [`seller:${slug}`] : []),
    `seller-products:${id}`,
  ];
}

/**
 * A seller was created: expire the sellers list and the seller's own profile
 * and products. A new seller sells nothing until it is approved.
 */
export async function handleSellerChanged(event: {
  data: Pick<Seller, "id" | "slug">;
}): Promise<void> {
  for (const tag of sellerTags(event.data)) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}

/**
 * A seller was changed, approved, suspended, rejected or deleted. Product
 * pages show its name and profile link, and a status or holiday change makes
 * its products available or not: expire the seller as above, and every
 * product list, page, search and filter.
 */
export async function handleSellerVisibilityChanged(event: {
  data: Pick<Seller, "id" | "slug">;
}): Promise<void> {
  for (const tag of [
    ...sellerTags(event.data),
    ...SURFACES.flatMap((surface) => {
      const suffix = cacheTagSuffix(surface);
      return [`products${suffix}`, `product-filters${suffix}`];
    }),
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}
