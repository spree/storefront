"use server";

import type {
  Cart,
  CreateCartParams,
  GiftCardRecipientParams,
} from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  clearCartCookies,
  getAccessToken,
  getCartId,
  getCartOptions,
  getCartToken,
  getClient,
  getLocaleOptions,
  getRefreshToken,
  requireCartId,
  setCartCookies,
} from "@/lib/spree";
import { isCartGone } from "@/lib/utils/cart-gone";
import { getCartQuantityRules } from "./quantity-rules";
import { actionResult } from "./utils";

/**
 * Whether a cart belongs to this storefront's sales channel. `carts.get` reads
 * a cart of any channel, so a cookie naming another channel's cart would
 * otherwise bring that cart in here.
 *
 * Returns true when the cart's channel is unknown (null) or matches — i.e. only
 * a *confirmed* mismatch rejects, so this never hides a legitimate cart.
 */
async function cartBelongsToStorefront(cart: Cart): Promise<boolean> {
  if (!cart.channel_id) return true; // channel unknown — can't reject

  try {
    const channel = await getClient().channel.get();
    return channel.id === cart.channel_id;
  } catch (error) {
    unstable_rethrow(error);
    // Channel lookup failed (transient) — don't reject on an unknown.
    return true;
  }
}

/**
 * Get the current cart. Returns null if no cart exists or it
 * could not be read; `lookUpCart` tells the two apart.
 */
export async function getCart(explicitCartId?: string): Promise<Cart | null> {
  try {
    return await loadCart(explicitCartId, false);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * The cart this browser holds, or null when it holds none; a failed read is no
 * success. Clears the cookies of a cart that is gone, so the browser calls it
 * inside `whileUsingCart`: a late answer must not clear a newer cart's.
 *
 * Like every action here that answers with the cart, it brings the quantity
 * rules of the cart's items along, so the two never show out of step.
 */
export async function lookUpCart() {
  return actionResult(
    async () => withQuantityRules(await loadCart(undefined, true)),
    "Failed to load cart",
  );
}

async function withQuantityRules<T extends Cart | null>(cart: T) {
  return { cart, quantityRules: await getCartQuantityRules(cart) };
}

/**
 * Throws when the cart could not be read, which says nothing about the cart.
 * `updateCookies` lets it drop a cart that is gone, or keep the one it found.
 */
async function loadCart(
  explicitCartId: string | undefined,
  updateCookies: boolean,
): Promise<Cart | null> {
  const spreeToken = await getCartToken(explicitCartId);
  const token = await getAccessToken();
  const cartId = explicitCartId ?? (await getCartId());
  const client = getClient();

  if (!cartId && !token) return null;

  try {
    if (cartId) {
      const cart = await client.carts.get(cartId, { spreeToken, token });

      // Not for an explicit cartId: checkout reads the cart it was given.
      if (!explicitCartId && !(await cartBelongsToStorefront(cart))) {
        if (updateCookies) await dropCartCookies();
        return null;
      }

      return cart;
    }

    // Authenticated user without stored cart ID — find their most recent cart.
    // carts.list is channel-scoped on the backend, so this only returns carts
    // for this channel; still verify before adopting into the cookie.
    if (token) {
      const response = await client.carts.list({ token });
      if (response.data.length > 0) {
        const cart = response.data[0];
        if (!(await cartBelongsToStorefront(cart))) return null;
        if (updateCookies) {
          await setCartCookies(cart.id, cart.token);
        }
        return cart;
      }
    }

    return null;
  } catch (error) {
    if (!isCartGone(error) && !(await isCartOfEndedSession(error))) throw error;
    // Cart not found (e.g., order was completed) — clear stale cookies.
    // Wrapped in try/catch because clearCartCookies sets cookies, which
    // is not allowed in Server Components (only in Server Actions).
    if (!explicitCartId && updateCookies) {
      await dropCartCookies();
    }
    return null;
  }
}

/**
 * Whether Spree asks for a sign-in to open the cart while this browser has no
 * session left to renew: a customer's cart no longer opens with its token
 * alone. Kept, it would fail every read and every add to cart. The customer
 * gets it back by signing in.
 */
async function isCartOfEndedSession(error: unknown): Promise<boolean> {
  return (
    error instanceof SpreeError &&
    error.code === "authentication_required" &&
    !(await getAccessToken()) &&
    !(await getRefreshToken())
  );
}

/** Best-effort cookie clear (cookies aren't writable during a Server Component render). */
async function dropCartCookies(): Promise<void> {
  try {
    await clearCartCookies();
  } catch {
    // Ignore — cookie clearing is best-effort
  }
}

/**
 * Get the existing cart or create a new one.
 */
export async function getOrCreateCart(
  params?: CreateCartParams,
): Promise<Cart> {
  // A cart that could not be read is not replaced with a new one.
  const existing = await loadCart(undefined, true);
  if (existing) return existing;

  const token = await getAccessToken();
  const localeOptions = await getLocaleOptions();
  const cartParams =
    params && Object.keys(params).length > 0 ? params : undefined;
  const cart = await getClient().carts.create(cartParams, {
    ...localeOptions,
    ...(token ? { token } : undefined),
  });

  await setCartCookies(cart.id, cart.token);

  updateTag("cart");
  return cart;
}

export async function clearCart() {
  return actionResult(async () => {
    await clearCartCookies();
    updateTag("cart");
    return {};
  }, "Failed to clear cart");
}

export async function addToCart(
  variantId: string,
  quantity: number,
  recipient?: GiftCardRecipientParams,
) {
  return actionResult(async () => {
    const cart = await getOrCreateCart();
    const options = await getCartOptions();

    const updatedCart = await getClient().carts.items.create(
      cart.id,
      { variant_id: variantId, quantity, recipient },
      options,
    );

    updateTag("cart");
    return withQuantityRules(updatedCart);
  }, "Failed to add item to cart");
}

export async function updateCartItem(lineItemId: string, quantity: number) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const cartId = await requireCartId();

    const cart = await getClient().carts.items.update(
      cartId,
      lineItemId,
      { quantity },
      options,
    );

    updateTag("cart");
    return withQuantityRules(cart);
  }, "Failed to update cart item");
}

export async function removeCartItem(lineItemId: string) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const cartId = await requireCartId();

    const cart = await getClient().carts.items.delete(
      cartId,
      lineItemId,
      options,
    );

    updateTag("cart");
    return withQuantityRules(cart);
  }, "Failed to remove cart item");
}

export async function associateCartWithUser() {
  return actionResult(async () => {
    const spreeToken = await getCartToken();
    const token = await getAccessToken();
    const cartId = await getCartId();
    if (!cartId || !token) return {};

    try {
      await getClient().carts.associate(cartId, {
        spreeToken,
        token,
      });
      updateTag("cart");
    } catch {
      // Cart might already belong to another user — clear it
      await clearCartCookies();
      updateTag("cart");
    }
    return {};
  }, "Failed to associate cart");
}
