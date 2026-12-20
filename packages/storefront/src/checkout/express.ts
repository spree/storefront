// The Store API side of an express checkout (Apple Pay, Google Pay and other
// wallet sheets): the sheet hands over the address in stages, and the cart
// follows it. The wallet itself belongs to the payment gateway's package.

import type { Cart, CartAddressParams, CountryCode } from "@spree/sdk";
import type { CartResult } from "../cart";
import {
  attachCartTokens,
  type CartTokenChange,
  cartTokensOf,
  latestCartTokens,
  type StorefrontContext,
  withCartTokens,
} from "../context";
import { completePaymentSession } from "../payment";
import {
  type CompleteOrderResult,
  completeOrder,
  getCheckoutCart,
  selectDeliveryRate,
  updateAddresses,
} from "./api";

/** The part of the shipping address a wallet sheet shares before payment. */
export interface ExpressCheckoutPartialAddress {
  city: string;
  postal_code: string;
  country_code: CountryCode;
  state_name?: string;
}

/**
 * Turns a non-Error failure into an Error carrying the step's own message,
 * and keeps on it the token change of the steps before (`earlier`) and of
 * this one, so the caller still remembers a cart adopted on the way.
 */
async function step<T>(
  work: Promise<T>,
  fallback: string,
  earlier?: CartTokenChange,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    const tokens = latestCartTokens(earlier, cartTokensOf(error));
    throw attachCartTokens(
      error instanceof Error ? error : new Error(fallback),
      tokens,
    );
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
  const updated = await step(
    updateAddresses(context, {
      shipping_address: {
        ...address,
        first_name: "Express",
        last_name: "Checkout",
        address1: "TBD",
        quick_checkout: true,
      },
    }),
    "Failed to update addresses",
  );

  const { cart, tokens } = await getCheckoutCart(
    withCartTokens(context, updated.tokens),
    cartId,
  );
  const latest = latestCartTokens(updated.tokens, tokens);
  if (!cart) {
    throw attachCartTokens(
      new Error("Failed to fetch cart after address update"),
      latest,
    );
  }

  return { cart, tokens: latest };
}

/**
 * Chooses the delivery rates the shopper picked in the sheet, one per
 * fulfillment, in order.
 *
 * @throws when a rate is refused or there is nothing to choose.
 */
export async function selectExpressRates(
  context: StorefrontContext,
  selections: Array<{ fulfillmentId: string; rateId: string }>,
): Promise<CartResult> {
  let cart: Cart | null = null;
  let tokens: CartResult["tokens"];

  for (const { fulfillmentId, rateId } of selections) {
    const result = await step(
      selectDeliveryRate(
        withCartTokens(context, tokens),
        fulfillmentId,
        rateId,
      ),
      "Failed to select delivery rate",
      tokens,
    );
    cart = result.cart;
    tokens = latestCartTokens(tokens, result.tokens);
  }

  if (!cart) throw new Error("No fulfillment selections provided");
  return { cart, tokens };
}

/**
 * Writes the email and the full addresses the sheet hands over once the
 * shopper approves the payment.
 */
export async function prepareExpressPayment(
  context: StorefrontContext,
  params: {
    email: string;
    shipAddress: CartAddressParams;
    billAddress: CartAddressParams;
  },
): Promise<CartResult> {
  return step(
    updateAddresses(context, {
      email: params.email,
      shipping_address: { ...params.shipAddress, quick_checkout: true },
      billing_address: { ...params.billAddress, quick_checkout: true },
    }),
    "Failed to update addresses",
  );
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
  const session = await step(
    completePaymentSession(context, sessionId),
    "Failed to complete payment session",
  );
  const result = await completeOrder(
    withCartTokens(context, session.tokens),
    cartId,
  );
  const tokens = latestCartTokens(session.tokens, result.tokens);
  if (!result.success) {
    throw attachCartTokens(new Error(result.error), tokens);
  }
  return { ...result, tokens };
}
