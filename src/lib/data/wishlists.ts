"use server";

import type { RequestOptions, Wishlist, WishlistItem } from "@spree/sdk";
import { updateTag } from "next/cache";
import {
  getAccessToken,
  getClient,
  getLocaleOptions,
  getRefreshToken,
  isAuthError,
  withAuthRefresh,
} from "@/lib/spree";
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
 * they have, else a new private one. Wishlists belong to a signed-in customer,
 * so every call carries the JWT in `options`.
 */
async function findOrCreateDefaultWishlist(
  options: RequestOptions,
): Promise<Wishlist> {
  const client = getClient();
  const { data } = await client.wishlists.list({ limit: 25 }, options);
  const existing = data.find((wishlist) => wishlist.is_default) ?? data[0];
  if (existing) return existing;

  return client.wishlists.create(
    { name: DEFAULT_WISHLIST_NAME, is_default: true, is_private: true },
    options,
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
 * for the current market. A guest, or a session that has run out, gets null.
 */
export async function getDefaultWishlist(): Promise<Wishlist | null> {
  if (!(await hasSession())) return null;

  try {
    const localeOptions = await getLocaleOptions();
    return await withAuthRefresh(async (options) => {
      const wishlist = await findOrCreateDefaultWishlist(options);
      return getClient().wishlists.get(
        wishlist.id,
        { expand: ["items.product"] },
        { ...options, ...localeOptions },
      );
    });
  } catch (error) {
    if (!isAuthError(error)) console.error(error);
    return null;
  }
}

/**
 * The saved items alone, for the header count and the hearts. A guest gets an
 * empty list.
 */
export async function getWishlistEntries(): Promise<WishlistEntry[]> {
  if (!(await hasSession())) return [];

  try {
    return await withAuthRefresh(async (options) => {
      const wishlist = await findOrCreateDefaultWishlist(options);
      const { items = [] } = await getClient().wishlists.get(
        wishlist.id,
        { expand: ["items"] },
        options,
      );
      return items.map(toEntry);
    });
  } catch (error) {
    if (!isAuthError(error)) console.error(error);
    return [];
  }
}

/** Saves a variant to the customer's default wishlist. */
export async function addToWishlist(variantId: string) {
  return actionResult(async () => {
    const item = await withAuthRefresh(async (options) => {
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
    await withAuthRefresh(async (options) => {
      const wishlist = await findOrCreateDefaultWishlist(options);
      await getClient().wishlists.items.delete(wishlist.id, itemId, options);
    });
    updateTag(WISHLIST_TAG);
    return {};
  }, "Failed to remove the item from your wishlist");
}
