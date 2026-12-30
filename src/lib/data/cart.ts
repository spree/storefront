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
  cacheTagSuffix,
  clearCartCookies,
  DEFAULT_SURFACE,
  getAccessToken,
  getCartId,
  getCartOptions,
  getCartToken,
  getClientForSurface,
  getLocaleOptions,
  getRefreshToken,
  isPoisonedDtcCartId,
  requireCartId,
  type Surface,
  setCartCookies,
} from "@/lib/spree";
import { isCartGone } from "@/lib/utils/cart-gone";
import { getCartQuantityRules } from "./quantity-rules";
import { actionResult } from "./utils";

/** Cache tag for a surface's cart, so DTC and wholesale carts invalidate independently. */
function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

/**
 * Whether a cart belongs to the given surface's sales channel. Cross-surface
 * isolation guard: a cart carries the channel it was created on (`channel_id`),
 * and each surface only shows its own channel's cart. Prevents a cart-id cookie
 * that was poisoned with another surface's cart from resurrecting
 * that cart via the intentionally cross-channel `carts.get` endpoint.
 *
 * Returns true when the cart's channel is unknown (null) or matches — i.e. only
 * a *confirmed* mismatch rejects, so this never hides a legitimate cart.
 */
async function cartBelongsToSurface(
  cart: Cart,
  surface: Surface,
): Promise<boolean> {
  if (!cart.channel_id) return true; // channel unknown — can't reject

  try {
    const channel = await getClientForSurface(surface).channel.get();
    return channel.id === cart.channel_id;
  } catch (error) {
    unstable_rethrow(error);
    // Channel lookup failed (transient) — don't reject on an unknown.
    return true;
  }
}

/**
 * Get the current cart for a surface. Returns null if no cart exists or it
 * could not be read; `lookUpCart` tells the two apart.
 */
export async function getCart(
  explicitCartId?: string,
  surface: Surface = DEFAULT_SURFACE,
): Promise<Cart | null> {
  try {
    return await loadCart(explicitCartId, surface, false);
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
export async function lookUpCart(surface: Surface = DEFAULT_SURFACE) {
  return actionResult(
    async () =>
      withQuantityRules(await loadCart(undefined, surface, true), surface),
    "Failed to load cart",
  );
}

async function withQuantityRules<T extends Cart | null>(
  cart: T,
  surface: Surface,
) {
  return { cart, quantityRules: await getCartQuantityRules(cart, surface) };
}

/**
 * Throws when the cart could not be read, which says nothing about the cart.
 * `updateCookies` lets it drop a cart that is gone, or keep the one it found.
 */
async function loadCart(
  explicitCartId: string | undefined,
  surface: Surface,
  updateCookies: boolean,
): Promise<Cart | null> {
  const spreeToken = await getCartToken(surface, explicitCartId);
  const token = await getAccessToken();
  const cartId = explicitCartId ?? (await getCartId(surface));
  const client = getClientForSurface(surface);

  if (!cartId && !token) return null;

  try {
    if (cartId) {
      // Guard the cookie-derived cart against cross-surface poisoning. Skipped
      // for an explicit cartId (the shared checkout resolves surface itself and
      // legitimately reads a cart by id across channels).
      if (!explicitCartId && (await isPoisonedDtcCartId(cartId, surface))) {
        if (updateCookies) await dropSurfaceCartCookies(surface);
        return null;
      }

      const cart = await client.carts.get(cartId, { spreeToken, token });

      if (!explicitCartId && !(await cartBelongsToSurface(cart, surface))) {
        if (updateCookies) await dropSurfaceCartCookies(surface);
        return null;
      }

      return cart;
    }

    // Authenticated user without stored cart ID — find their most recent cart.
    // carts.list is channel-scoped on the backend, so this only returns carts
    // for the surface's channel; still verify before adopting into the cookie.
    if (token) {
      const response = await client.carts.list({ token });
      if (response.data.length > 0) {
        const cart = response.data[0];
        if (!(await cartBelongsToSurface(cart, surface))) return null;
        if (updateCookies) {
          await setCartCookies(cart.id, cart.token, surface);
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
      await dropSurfaceCartCookies(surface);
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
async function dropSurfaceCartCookies(surface: Surface): Promise<void> {
  try {
    await clearCartCookies(surface);
  } catch {
    // Ignore — cookie clearing is best-effort
  }
}

/**
 * Get existing cart or create a new one on a surface. Wholesale carts are
 * created through the wholesale client so the order attributes to the wholesale
 * channel and inherits its no-guest-checkout rule.
 */
export async function getOrCreateCart(
  params?: CreateCartParams,
  surface: Surface = DEFAULT_SURFACE,
): Promise<Cart> {
  // A cart that could not be read is not replaced with a new one.
  const existing = await loadCart(undefined, surface, true);
  if (existing) return existing;

  const token = await getAccessToken();
  const localeOptions = await getLocaleOptions();
  const cartParams =
    params && Object.keys(params).length > 0 ? params : undefined;
  const cart = await getClientForSurface(surface).carts.create(cartParams, {
    ...localeOptions,
    ...(token ? { token } : undefined),
  });

  await setCartCookies(cart.id, cart.token, surface);

  updateTag(cartTag(surface));
  return cart;
}

export async function clearCart(surface: Surface = DEFAULT_SURFACE) {
  return actionResult(async () => {
    await clearCartCookies(surface);
    updateTag(cartTag(surface));
    return {};
  }, "Failed to clear cart");
}

export async function addToCart(
  variantId: string,
  quantity: number,
  surface: Surface = DEFAULT_SURFACE,
  recipient?: GiftCardRecipientParams,
) {
  return actionResult(async () => {
    const cart = await getOrCreateCart(undefined, surface);
    const options = await getCartOptions(surface);

    const updatedCart = await getClientForSurface(surface).carts.items.create(
      cart.id,
      { variant_id: variantId, quantity, recipient },
      options,
    );

    updateTag(cartTag(surface));
    return withQuantityRules(updatedCart, surface);
  }, "Failed to add item to cart");
}

export async function updateCartItem(
  lineItemId: string,
  quantity: number,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const options = await getCartOptions(surface);
    const cartId = await requireCartId(surface);

    const cart = await getClientForSurface(surface).carts.items.update(
      cartId,
      lineItemId,
      { quantity },
      options,
    );

    updateTag(cartTag(surface));
    return withQuantityRules(cart, surface);
  }, "Failed to update cart item");
}

export async function removeCartItem(
  lineItemId: string,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const options = await getCartOptions(surface);
    const cartId = await requireCartId(surface);

    const cart = await getClientForSurface(surface).carts.items.delete(
      cartId,
      lineItemId,
      options,
    );

    updateTag(cartTag(surface));
    return withQuantityRules(cart, surface);
  }, "Failed to remove cart item");
}

export async function associateCartWithUser(
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const spreeToken = await getCartToken(surface);
    const token = await getAccessToken();
    const cartId = await getCartId(surface);
    if (!cartId || !token) return {};

    try {
      await getClientForSurface(surface).carts.associate(cartId, {
        spreeToken,
        token,
      });
      updateTag(cartTag(surface));
    } catch {
      // Cart might already belong to another user — clear it
      await clearCartCookies(surface);
      updateTag(cartTag(surface));
    }
    return {};
  }, "Failed to associate cart");
}
