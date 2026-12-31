import { storeSetting } from "./proxy-lookup";

const storefrontAccess = storeSetting(
  "the channel's storefront access",
  async (client) => (await client.channel.get()).storefront_access,
);

/** Forget the answer. For tests. */
export const clearStorefrontAccessCache = storefrontAccess.clear;

/**
 * The channel's storefront access as of the last minute: `public`,
 * `prices_hidden`, `login_required` or `company_required`. Null when the Store
 * API has never answered. `fresh` asks again now, and is null when that fails.
 */
export const latestStorefrontAccess = storefrontAccess.latest;

/**
 * Whether the store shows its catalog to signed-in customers only: its
 * channel's storefront access is "Login required". For the proxy, where
 * `"use cache"` is not available. Server Components and Server Actions ask
 * `@/lib/data/storefront-access` instead.
 *
 * Without an answer the visitor is let in. Spree itself still refuses the
 * catalog to guests, so nothing is shown that should not be.
 */
export async function storeRequiresSignIn(): Promise<boolean> {
  return (await latestStorefrontAccess()) === "login_required";
}
