"use server";

import type {
  Cart,
  CreateCartParams,
  GiftCardRecipientParams,
} from "@spree/sdk";
import * as cart from "@spree/storefront/cart";
import { cartTokensOf } from "@spree/storefront/context";
import { updateTag } from "next/cache";
import {
  cacheTagSuffix,
  clearCartCookies,
  DEFAULT_SURFACE,
  getStorefrontContext,
  persistCartTokens,
  type Surface,
  settleCartTokens,
} from "@/lib/spree";
import { actionResult } from "./utils";

/** Cache tag for a surface's cart, so DTC and wholesale carts invalidate independently. */
function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

/**
 * Get the current cart for a surface. Returns null if no cart exists.
 *
 * An explicit `cartId` reads that cart across channels (the shared checkout
 * resolves the surface itself) and never touches the cart cookies. Cookie
 * changes are best-effort, since this also runs in Server Components, where
 * cookies can't be written.
 */
export async function getCart(
  explicitCartId?: string,
  surface: Surface = DEFAULT_SURFACE,
): Promise<Cart | null> {
  const context = await getStorefrontContext(surface);
  const result = await cart.getCart(context, { cartId: explicitCartId });
  const { cart: current } = await settleCartTokens(surface, result, {
    bestEffort: true,
  });
  return current;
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
  const context = await getStorefrontContext(surface);
  const result = await settleCartTokens(
    surface,
    await cart.getOrCreateCart(context, params),
  );
  if (result.created) updateTag(cartTag(surface));
  return result.cart;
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
    const context = await getStorefrontContext(surface);
    let added: Awaited<ReturnType<typeof cart.addItem>>;
    try {
      added = await cart.addItem(context, variantId, quantity, recipient);
    } catch (error) {
      // A cart created on the way stays remembered even when the item is
      // refused, so the next add doesn't create yet another one.
      await persistCartTokens(surface, cartTokensOf(error));
      throw error;
    }
    const result = await settleCartTokens(surface, added);
    updateTag(cartTag(surface));
    return { cart: result.cart };
  }, "Failed to add item to cart");
}

export async function updateCartItem(
  lineItemId: string,
  quantity: number,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const context = await getStorefrontContext(surface);
    const result = await settleCartTokens(
      surface,
      await cart.updateItem(context, lineItemId, quantity),
    );
    updateTag(cartTag(surface));
    return { cart: result.cart };
  }, "Failed to update cart item");
}

export async function removeCartItem(
  lineItemId: string,
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const context = await getStorefrontContext(surface);
    const result = await settleCartTokens(
      surface,
      await cart.removeItem(context, lineItemId),
    );
    updateTag(cartTag(surface));
    return { cart: result.cart };
  }, "Failed to remove cart item");
}

export async function associateCartWithUser(
  surface: Surface = DEFAULT_SURFACE,
) {
  return actionResult(async () => {
    const context = await getStorefrontContext(surface);
    const result = await settleCartTokens(
      surface,
      await cart.associateCart(context),
    );
    if (result.attempted) updateTag(cartTag(surface));
    return {};
  }, "Failed to associate cart");
}
