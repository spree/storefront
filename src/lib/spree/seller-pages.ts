import { storeSetting } from "./proxy-lookup";

const sellerPages = storeSetting(
  "whether the store shows sellers",
  async (client) => (await client.store.get()).seller_pages,
);

/** Forget the answer. For tests. */
export const clearSellerPagesCache = sellerPages.clear;

/**
 * Whether the store shows its sellers, as of the last minute. Null when the
 * Store API has never answered. For the proxy, which asks only for a
 * `/sellers` URL, and to notice a change. Pages ask `@/lib/data/seller-pages`.
 */
export const latestSellerPages = sellerPages.latest;

/** Whether a storefront path is the seller directory or a page below it. */
export function isSellerPath(path: string): boolean {
  return /^\/sellers(\/|$)/.test(path);
}
