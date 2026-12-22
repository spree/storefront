"use server";

import { type Cart, SpreeError } from "@spree/sdk";
import { getClient, setCartCookies } from "@/lib/spree";

export type AgentCartLookup =
  | { found: true; cart: Cart }
  | { found: false; reason: "invalid" | "error" };

/**
 * Read the cart a shopping agent's checkout link names, without taking it
 * over. A link preview or a mail scanner that opens the link only reads it.
 * A cart Spree does not find with this token is "invalid": the link was
 * already used, or the order was placed. Anything else is "error", so the
 * page can offer a retry rather than calling a good link broken.
 */
export async function getAgentCart(
  cartId: string,
  token: string,
): Promise<AgentCartLookup> {
  try {
    return {
      found: true,
      cart: await getClient().carts.get(cartId, {}, { spreeToken: token }),
    };
  } catch (error) {
    return { found: false, reason: refusal(error) };
  }
}

/** A link Spree refuses for its token is "invalid"; any other failure is "error". */
function refusal(error: unknown): "invalid" | "error" {
  const status = error instanceof SpreeError ? error.status : undefined;
  return status === 404 || status === 403 ? "invalid" : "error";
}

export type AgentCheckoutResult =
  | { success: true; cartId: string }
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
  try {
    const cart = await getClient().carts.rotateToken(cartId, {
      spreeToken: token,
      idempotencyKey,
    });
    await setCartCookies(cart.id, cart.token);
    return { success: true, cartId: cart.id };
  } catch (error) {
    return { success: false, reason: refusal(error) };
  }
}
