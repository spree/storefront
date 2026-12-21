"use server";

import { type Cart, SpreeError } from "@spree/sdk";
import { getClient, setCartCookies } from "@/lib/spree";
import { actionResult } from "./utils";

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
    const status = error instanceof SpreeError ? error.status : undefined;
    return {
      found: false,
      reason: status === 404 || status === 403 ? "invalid" : "error",
    };
  }
}

const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

/**
 * Take over the cart from the link: Spree replaces its token, so the link and
 * the agent's copy of the token stop opening it, and this browser keeps the
 * new one. Called after a button press only. The browser sends the same
 * `idempotencyKey` for every attempt at one takeover, so when an answer is
 * lost a retry with the old token gets the same new token back.
 */
export async function continueAgentCheckout(
  cartId: string,
  token: string,
  idempotencyKey: string,
) {
  return actionResult(async () => {
    if (
      typeof idempotencyKey !== "string" ||
      idempotencyKey.length === 0 ||
      idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH
    ) {
      throw new Error("Could not open the cart");
    }
    const cart = await getClient().carts.rotateToken(cartId, {
      spreeToken: token,
      idempotencyKey,
    });
    await setCartCookies(cart.id, cart.token);
    return { cartId: cart.id };
  }, "Could not open the cart");
}
