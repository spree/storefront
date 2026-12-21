// The Store API side of an express checkout (Apple Pay, Google Pay and other
// wallet sheets): the sheet hands over the address in stages, and the cart
// follows it. The wallet itself belongs to the payment gateway's package.

import type { Cart, CartAddressParams, CountryCode } from "@spree/sdk";
import { type CartResult, getCart } from "../cart";
import { attachCartTokens, type StorefrontContext } from "../context";
import { cartOptions } from "../internal/options";
import { rememberUnrememberedCart } from "../internal/surface";
import { completePaymentSession } from "../payment";
import { type CompleteOrderResult, completeOrder } from "./api";

// Every step names the cart the sheet opened on (`cartId`), never one resolved
// again from the context: the total the sheet shows, the rates it quotes and
// the payment it takes all belong to that one cart.

/** The part of the shipping address a wallet sheet shares before payment. */
export interface ExpressCheckoutPartialAddress {
  city: string;
  postal_code: string;
  country_code: CountryCode;
  state_name?: string;
}

/** Turns a non-Error failure into an Error carrying the step's own message. */
async function step<T>(work: Promise<T>, fallback: string): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw error instanceof Error ? error : new Error(fallback);
  }
}

/**
 * Prices delivery for the partial address a wallet sheet shares before the
 * shopper pays. The rest of the address is a placeholder the sheet's full
 * address replaces in `prepareExpressPayment`.
 *
 * @throws when the address is refused or the cart can't be read back.
 */
export async function resolveExpressShipping(
  context: StorefrontContext,
  cartId: string,
  address: ExpressCheckoutPartialAddress,
): Promise<CartResult> {
  await step(
    context.client.carts.update(
      cartId,
      {
        shipping_address: {
          ...address,
          first_name: "Express",
          last_name: "Checkout",
          address1: "TBD",
          quick_checkout: true,
        },
      },
      cartOptions(context),
    ),
    "Failed to update addresses",
  );

  // Read by id, so the cart that comes back is the sheet's own.
  const { cart } = await getCart(context, { cartId });
  if (!cart) throw new Error("Failed to fetch cart after address update");
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/**
 * Chooses the delivery rates the shopper picked in the sheet, one per
 * fulfillment, in order.
 *
 * @throws when a rate is refused or there is nothing to choose.
 */
export async function selectExpressRates(
  context: StorefrontContext,
  cartId: string,
  selections: Array<{ fulfillmentId: string; rateId: string }>,
): Promise<CartResult> {
  let cart: Cart | null = null;
  for (const { fulfillmentId, rateId } of selections) {
    cart = await step(
      context.client.carts.fulfillments.update(
        cartId,
        fulfillmentId,
        { selected_delivery_rate_id: rateId },
        cartOptions(context),
      ),
      "Failed to select delivery rate",
    );
  }

  if (!cart) throw new Error("No fulfillment selections provided");
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/**
 * Writes the email and the full addresses the sheet hands over once the
 * shopper approves the payment.
 */
export async function prepareExpressPayment(
  context: StorefrontContext,
  cartId: string,
  params: {
    email: string;
    shipAddress: CartAddressParams;
    billAddress: CartAddressParams;
  },
): Promise<CartResult> {
  const cart = await step(
    context.client.carts.update(
      cartId,
      {
        email: params.email,
        shipping_address: { ...params.shipAddress, quick_checkout: true },
        billing_address: { ...params.billAddress, quick_checkout: true },
      },
      cartOptions(context),
    ),
    "Failed to update addresses",
  );
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/**
 * Completes the payment session the sheet paid in, then places the order.
 *
 * @throws when the session can't be completed or the order is refused.
 */
export async function finalizeExpressCheckout(
  context: StorefrontContext,
  cartId: string,
  sessionId: string,
): Promise<Extract<CompleteOrderResult, { success: true }>> {
  await step(
    completePaymentSession(context, cartId, sessionId),
    "Failed to complete payment session",
  );
  const result = await completeOrder(context, cartId);
  if (!result.success) {
    throw attachCartTokens(new Error(result.error), result.tokens);
  }
  return result;
}
