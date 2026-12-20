import type { Cart } from "@spree/sdk";
import type { CartTokenChange, StorefrontContext } from "../context";

/** The cart's credentials alone: the guest token and the customer JWT. */
export function cartAuth(context: StorefrontContext) {
  return { spreeToken: context.spreeToken, token: context.token };
}

/**
 * What a cart, checkout or payment request sends: the cart's credentials, the
 * buyer's IP address, and the shopper's language, so the messages Spree writes
 * (requirements, errors) and line item names come back translated. Not the
 * country: on a cart it would pick the market and currency.
 */
export function cartOptions(context: StorefrontContext) {
  return {
    ...(context.buyerIp ? { buyerIp: context.buyerIp } : {}),
    spreeToken: context.spreeToken,
    token: context.token,
    locale: context.locale,
  };
}

/** The shopper's language and country, which pick translations and the market. */
export function localeOptions(context: StorefrontContext) {
  return { locale: context.locale, country: context.country };
}

/** What a customer account request sends: the JWT and the buyer's IP address. */
export function customerOptions(context: StorefrontContext) {
  return {
    ...(context.buyerIp ? { buyerIp: context.buyerIp } : {}),
    token: context.token,
  };
}

/** A change that remembers the given cart. */
export function rememberCart(
  cart: Pick<Cart, "id" | "token">,
): CartTokenChange {
  return { type: "set", cartId: cart.id, spreeToken: cart.token };
}

export const FORGET_CART: CartTokenChange = { type: "clear" };

/** An error's message, or the fallback when it carries none. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
