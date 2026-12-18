"use server";

import type { Cart } from "@spree/sdk";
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
    const status =
      error && typeof error === "object" && "status" in error
        ? (error as { status?: number }).status
        : undefined;
    return {
      found: false,
      reason: status === 404 || status === 403 ? "invalid" : "error",
    };
  }
}

/**
 * Take over the cart from the link: Spree replaces its token, so the link and
 * the agent's copy of the token stop opening it, and this browser keeps the
 * new one. Called from a button press only.
 */
export async function continueAgentCheckout(cartId: string, token: string) {
  return actionResult(async () => {
    const cart = await getClient().carts.rotateToken(cartId, {
      spreeToken: token,
    });
    await setCartCookies(cart.id, cart.token);
    return { cartId: cart.id };
  }, "Could not open the cart");
}
