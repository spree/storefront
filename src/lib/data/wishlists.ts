"use server";

import type { RequestOptions, Wishlist, WishlistItem } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  getAccessToken,
  getClient,
  getLocaleOptions,
  getRefreshToken,
  isAuthError,
  withAuthRefresh,
} from "@/lib/spree";
import { askForBuyingCompany } from "./buyer-reads";
import { actionResult } from "./utils";

/** Cache tag for the signed-in customer's wishlist. */
const WISHLIST_TAG = "wishlist";

/** The name a wishlist gets when the customer has none yet. */
const DEFAULT_WISHLIST_NAME = "Wishlist";

/** A saved item as the storefront tracks it: which product and variant. */
export interface WishlistEntry {
  id: string;
  productId: string;
  variantId: string;
}

function toEntry(item: WishlistItem): WishlistEntry {
  return {
    id: item.id,
    productId: item.product_id,
    variantId: item.variant_id,
  };
}

/**
 * The customer's default wishlist: the one marked `is_default`, else the first
 * they have, else null. Wishlists belong to a signed-in customer, so every
 * call carries the JWT in `options`.
 */
async function findDefaultWishlist(
  options: RequestOptions,
): Promise<Wishlist | null> {
  const { data } = await getClient().wishlists.list({ limit: 25 }, options);
  return data.find((wishlist) => wishlist.is_default) ?? data[0] ?? null;
}

/**
 * The customer's default wishlist, creating a private one when they have
 * none. Only a save creates one: reads run side by side (the header count,
 * the wishlist page), and each creating its own would leave the customer
 * with several wishlists whose items the pages no longer agree on.
 */
async function findOrCreateDefaultWishlist(
  options: RequestOptions,
): Promise<Wishlist> {
  const existing = await findDefaultWishlist(options);
  if (existing) return existing;

  return getClient().wishlists.create(
    { name: DEFAULT_WISHLIST_NAME, is_default: true, is_private: true },
    options,
  );
}

/**
 * Runs a request as the customer, for the company they chose: what they may
 * save, and its price, follow it.
 */
function asBuyer<T>(ask: (options: RequestOptions) => Promise<T>): Promise<T> {
  return withAuthRefresh((options) =>
    askForBuyingCompany((company) => ask({ ...options, ...company })),
  );
}

async function hasSession(): Promise<boolean> {
  const [accessToken, refreshToken] = await Promise.all([
    getAccessToken(),
    getRefreshToken(),
  ]);
  return Boolean(accessToken || refreshToken);
}

/**
 * The signed-in customer's default wishlist with each item's product, priced
 * for the current market. A guest, a session that has run out, or a customer
 * who has saved nothing yet gets null.
 */
export async function getDefaultWishlist(): Promise<Wishlist | null> {
  if (!(await hasSession())) return null;

  try {
    const localeOptions = await getLocaleOptions();
    return await asBuyer(async (options) => {
      const wishlist = await findDefaultWishlist(options);
      if (!wishlist) return null;
      return getClient().wishlists.get(
        wishlist.id,
        { expand: ["items.product"] },
        { ...options, ...localeOptions },
      );
    });
  } catch (error) {
    unstable_rethrow(error);
    if (!isAuthError(error)) console.error(error);
    return null;
  }
}

/**
 * The saved items alone, for the header count and the hearts. A guest gets an
 * empty list; null means the Store API could not be read, so the caller
 * knows nothing rather than "nothing is saved".
 */
export async function getWishlistEntries(): Promise<WishlistEntry[] | null> {
  if (!(await hasSession())) return [];

  try {
    return await asBuyer(async (options) => {
      const wishlist = await findDefaultWishlist(options);
      if (!wishlist) return [];
      const { items = [] } = await getClient().wishlists.get(
        wishlist.id,
        { expand: ["items"] },
        options,
      );
      return items.map(toEntry);
    });
  } catch (error) {
    unstable_rethrow(error);
    if (isAuthError(error)) return [];
    console.error(error);
    return null;
  }
}

/** Saves a variant to the customer's default wishlist. */
export async function addToWishlist(variantId: string) {
  return actionResult(async () => {
    const item = await asBuyer(async (options) => {
      const wishlist = await findOrCreateDefaultWishlist(options);
      return getClient().wishlists.items.create(
        wishlist.id,
        { variant_id: variantId, quantity: 1 },
        options,
      );
    });
    updateTag(WISHLIST_TAG);
    return { item: toEntry(item) };
  }, "Failed to save the item to your wishlist");
}

/** Removes an item from the customer's default wishlist. */
export async function removeFromWishlist(itemId: string) {
  return actionResult(async () => {
    await asBuyer(async (options) => {
      const wishlist = await findDefaultWishlist(options);
      if (!wishlist) return;
      await getClient().wishlists.items.delete(wishlist.id, itemId, options);
    });
    updateTag(WISHLIST_TAG);
    return {};
  }, "Failed to remove the item from your wishlist");
}
