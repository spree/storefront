"use server";

import type { Cart, CartAddressParams, Order, OrderGroup } from "@spree/sdk";
import * as checkout from "@spree/storefront/checkout";
import type {
  StorefrontContext,
  WithCartTokens,
} from "@spree/storefront/context";
import { updateTag } from "next/cache";
import {
  cacheTagSuffix,
  getStorefrontContext,
  settleCartCall,
} from "@/lib/spree";
import { resolveSurfaceForCheckoutWrite } from "./checkout";
import { createCheckoutPaymentSession } from "./payment";
import { actionResult } from "./utils";

export type { ExpressCheckoutPartialAddress } from "@spree/storefront/checkout";

/**
 * Runs an express checkout step on the surface `cartId` belongs to: writes
 * the cart token change it returns and invalidates the surface's checkout
 * (and its cart, when the step placed the order).
 */
async function expressStep<T extends WithCartTokens>(
  cartId: string,
  run: (context: StorefrontContext) => Promise<T>,
  { placesOrder = false }: { placesOrder?: boolean } = {},
) {
  const surface = await resolveSurfaceForCheckoutWrite(cartId);
  const context = await getStorefrontContext(surface);
  try {
    return await settleCartCall(surface, run(context));
  } finally {
    // Each step writes to the cart before it can fail, so checkout is read
    // again whatever came of it.
    updateTag(`checkout${cacheTagSuffix(surface)}`);
    if (placesOrder) updateTag(`cart${cacheTagSuffix(surface)}`);
  }
}

export async function expressCheckoutResolveShipping(
  cartId: string,
  address: checkout.ExpressCheckoutPartialAddress,
): Promise<{ success: true; cart: Cart } | { success: false; error: string }> {
  return actionResult(async () => {
    const { cart } = await expressStep(cartId, (context) =>
      checkout.resolveExpressShipping(context, cartId, address),
    );
    return { cart };
  }, "Failed to resolve shipping");
}

export async function expressCheckoutSelectRates(
  cartId: string,
  selections: Array<{ fulfillmentId: string; rateId: string }>,
): Promise<{ success: true; cart: Cart } | { success: false; error: string }> {
  return actionResult(async () => {
    const { cart } = await expressStep(cartId, (context) =>
      checkout.selectExpressRates(context, cartId, selections),
    );
    return { cart };
  }, "Failed to select shipping rates");
}

export async function expressCheckoutPreparePayment(
  cartId: string,
  params: {
    email: string;
    shipAddress: CartAddressParams;
    billAddress: CartAddressParams;
  },
): Promise<{ success: true; cart: Cart } | { success: false; error: string }> {
  return actionResult(async () => {
    const { cart } = await expressStep(cartId, (context) =>
      checkout.prepareExpressPayment(context, cartId, params),
    );
    return { cart };
  }, "Failed to prepare payment");
}

// Stripe-specific: the wallet's payment method rides in the session's
// external data. Moves to the Stripe payments package with the wallet.
export async function expressCheckoutCreateSession(
  cartId: string,
  paymentMethodId: string,
  gatewayPaymentMethodId: string,
): ReturnType<typeof createCheckoutPaymentSession> {
  return createCheckoutPaymentSession(cartId, paymentMethodId, {
    stripe_payment_method_id: gatewayPaymentMethodId,
  });
}

export async function expressCheckoutFinalize(
  cartId: string,
  sessionId: string,
): Promise<
  | { success: true; order: Order | OrderGroup | null }
  | { success: false; error: string }
> {
  return actionResult(async () => {
    const { order } = await expressStep(
      cartId,
      (context) => checkout.finalizeExpressCheckout(context, cartId, sessionId),
      { placesOrder: true },
    );
    return { order };
  }, "Failed to finalize order");
}
