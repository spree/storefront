"use server";

import type { Cart } from "@spree/sdk";
import { type CartRegion, cartRegion } from "@/lib/agent-checkout-link";
import {
  getAccessToken,
  getBuyerIpOptions,
  getCartId,
  getClient,
  keepReplacedCart,
  setCartCookies,
  withAuthRefresh,
} from "@/lib/spree";
import { isCartGone } from "@/lib/utils/cart-gone";

export type AgentCartLookup =
  | { found: true; cart: Cart }
  | { found: false; reason: "invalid" | "held" | "error" };

/** The link's id goes into a Store API path, so it may not hold a separator. */
const CART_ID = /^\w+$/;

function isLink(cartId: unknown, token: unknown): boolean {
  return (
    typeof cartId === "string" &&
    CART_ID.test(cartId) &&
    typeof token === "string" &&
    token.length > 0
  );
}

/**
 * Read the cart a shopping agent's checkout link names, without taking it
 * over. A link preview or a mail scanner that opens the link only reads it.
 * A cart Spree does not find with this token is "invalid": the link was
 * already used, or the order was placed. When this browser is the one that
 * used it, the cart is "held" here. Anything else is "error", so the page can
 * offer a retry rather than calling a good link broken.
 */
export async function getAgentCart(
  cartId: string,
  token: string,
): Promise<AgentCartLookup> {
  if (!isLink(cartId, token)) return { found: false, reason: "invalid" };
  try {
    const cart = await getClient().carts.get(
      cartId,
      {},
      { ...(await getBuyerIpOptions()), spreeToken: token },
    );
    // Spree reads a cart of any channel. Agents build theirs in this one, so
    // another channel's has no place here. A failed lookup is an "error".
    if (cart.channel_id) {
      const channel = await getClient().channel.get();
      if (channel.id !== cart.channel_id) {
        return { found: false, reason: "invalid" };
      }
    }
    return { found: true, cart };
  } catch (error) {
    const reason = refusal(error);
    const held = reason === "invalid" && (await getCartId()) === cartId;
    return { found: false, reason: held ? "held" : reason };
  }
}

/**
 * A link Spree refuses for its token, or because the cart became an order
 * meanwhile, is "invalid"; any other failure is "error".
 */
function refusal(error: unknown): "invalid" | "error" {
  return isCartGone(error) ? "invalid" : "error";
}

export type AgentCheckoutResult =
  | { success: true; cartId: string; region: CartRegion }
  | { success: false; reason: "invalid" | "error" };

const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

/**
 * Take over the cart from the link: Spree replaces its token, so the link and
 * the agent's copy of the token stop opening it, and this browser keeps the
 * new one. Called after a button press only. The browser sends the same
 * `idempotencyKey` for every attempt at one takeover, so when an answer is
 * lost a retry with the old token gets the same new token back. A refused
 * token is "invalid": the link was used, or the takeover's key expired.
 */
export async function continueAgentCheckout(
  cartId: string,
  token: string,
  idempotencyKey: string,
): Promise<AgentCheckoutResult> {
  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.length === 0 ||
    idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH
  ) {
    return { success: false, reason: "error" };
  }
  if (!isLink(cartId, token)) return { success: false, reason: "invalid" };
  try {
    const cart = await getClient().carts.rotateToken(cartId, {
      ...(await getBuyerIpOptions()),
      spreeToken: token,
      idempotencyKey,
    });
    await keepReplacedCart(cart.id);
    await setCartCookies(cart.id, cart.token);
    await adoptCart(cart);
    return { success: true, cartId: cart.id, region: cartRegion(cart) };
  } catch (error) {
    return { success: false, reason: refusal(error) };
  }
}

/**
 * Give the cart to the signed-in customer, as signing in does with a guest
 * cart. If that fails the cart stays a guest's, which can still check out.
 */
async function adoptCart(cart: Cart): Promise<void> {
  if (!(await getAccessToken())) return;
  try {
    await withAuthRefresh((options) =>
      getClient().carts.associate(cart.id, {
        ...options,
        spreeToken: cart.token,
      }),
    );
  } catch (error) {
    console.error(error);
  }
}
