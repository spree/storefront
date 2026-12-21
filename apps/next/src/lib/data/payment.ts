"use server";

import type { Order, OrderGroup } from "@spree/sdk";
import * as checkout from "@spree/storefront/checkout";
import * as payment from "@spree/storefront/payment";
import { updateTag } from "next/cache";
import {
  cacheTagSuffix,
  getStorefrontContext,
  type Surface,
  settleCartCall,
} from "@/lib/spree";
import {
  resolveSurfaceForCart,
  resolveSurfaceForCartVerified,
  resolveSurfaceForCheckoutWrite,
} from "./checkout";
import { actionResult } from "./utils";

function checkoutTag(surface: Surface): string {
  return `checkout${cacheTagSuffix(surface)}`;
}

function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

/** The context for the surface `cartId` belongs to, confirmed by its channel. */
async function contextForCart(cartId: string) {
  const surface = await resolveSurfaceForCheckoutWrite(cartId);
  return { surface, context: await getStorefrontContext(surface) };
}

export async function createCheckoutPaymentSession(
  cartId: string,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
) {
  return actionResult(async () => {
    const { surface, context } = await contextForCart(cartId);
    const { session, cart } = await settleCartCall(
      surface,
      payment.createPaymentSession(
        context,
        cartId,
        paymentMethodId,
        externalData,
      ),
    );
    updateTag(checkoutTag(surface));
    return { session, cart };
  }, "Failed to create payment session");
}

/**
 * Syncs an existing payment session with the provider (e.g. after the cart
 * total changed). Keeps the provider-side session — and therefore the
 * mounted gateway form — alive, unlike creating a fresh session.
 */
export async function updateCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
  params: { amount?: string; external_data?: Record<string, unknown> } = {},
) {
  return actionResult(async () => {
    const { surface, context } = await contextForCart(cartId);
    const { session, cart } = await settleCartCall(
      surface,
      payment.updatePaymentSession(context, cartId, sessionId, params),
    );
    updateTag(checkoutTag(surface));
    return { session, cart };
  }, "Failed to update payment session");
}

/**
 * Creates a direct payment for non-session payment methods
 * (e.g. Check, Cash on Delivery, Bank Transfer).
 */
export async function createDirectPayment(
  cartId: string,
  paymentMethodId: string,
) {
  return actionResult(async () => {
    const { surface, context } = await contextForCart(cartId);
    const result = await settleCartCall(
      surface,
      payment.createPayment(context, cartId, paymentMethodId),
    );
    updateTag(checkoutTag(surface));
    return { payment: result.payment, cart: result.cart };
  }, "Failed to create payment");
}

/** Reads a payment session, e.g. to see whether it is still open after a failed completion. */
export async function getCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
) {
  return actionResult(async () => {
    const { surface, context } = await contextForCart(cartId);
    const { session } = await settleCartCall(
      surface,
      payment.getPaymentSession(context, cartId, sessionId),
    );
    return { session };
  }, "Failed to load payment session");
}

export async function completeCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
  params?: { session_result?: string; external_data?: Record<string, unknown> },
) {
  return actionResult(async () => {
    const { surface, context } = await contextForCart(cartId);
    const { session } = await settleCartCall(
      surface,
      payment.completePaymentSession(context, cartId, sessionId, params),
    );
    updateTag(checkoutTag(surface));
    return { session };
  }, "Failed to complete payment session");
}

/** Invalidates the surface's checkout and cart when the result says they changed. */
function invalidateIfStale(surface: Surface, staleCart: boolean): void {
  if (!staleCart) return;
  updateTag(checkoutTag(surface));
  updateTag(cartTag(surface));
}

/**
 * Completes the order. A 403 (completed already, e.g. by a webhook handler)
 * counts as success, and so does a 422 when the order exists; either way the
 * order is fetched so the thank-you page can cache it. See
 * `completeOrder` in `@spree/storefront/checkout`.
 */
export async function completeCheckoutOrder(
  cartId: string,
  knownSurface?: Surface,
): Promise<
  | { success: true; order: Order | OrderGroup | null }
  | { success: false; error: string }
> {
  const surface = knownSurface ?? (await resolveSurfaceForCart(cartId));
  try {
    const context = await getStorefrontContext(surface);
    const { staleCart, ...result } = await settleCartCall(
      surface,
      checkout.completeOrder(context, cartId),
    );
    invalidateIfStale(surface, staleCart);
    return result;
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to complete order",
    };
  }
}

/**
 * Confirms payment and completes the order after returning from an offsite
 * payment gateway (e.g. CashApp, 3D Secure).
 */
export async function confirmPaymentAndCompleteCart(
  cartId: string,
  sessionId?: string,
  sessionResult?: string,
  redirectResult?: string,
  adyenSessionId?: string,
): Promise<
  | { success: true; order: Order | OrderGroup | null }
  | { success: false; error: string }
> {
  // Cookies may have been cleared during the offsite redirect, so verify the
  // surface against the cart's own channel rather than trusting the cookie.
  const verifiedSurface = await resolveSurfaceForCartVerified(cartId);
  if (verifiedSurface === "unverified") {
    // The wholesale check couldn't run to completion (transient fetch/channel
    // failure). Fail closed rather than defaulting to DTC: completing a
    // possibly-wholesale checkout through the DTC client, or reporting success
    // for a cart we couldn't fetch, would be worse than asking the caller to
    // retry once the backend recovers.
    return {
      success: false,
      error: "Couldn't confirm your order yet. Please try again in a moment.",
    };
  }
  const surface = verifiedSurface;
  try {
    const context = await getStorefrontContext(surface);
    const { staleCart, ...result } = await settleCartCall(
      surface,
      payment.confirmPaymentAndComplete(context, cartId, {
        sessionId,
        sessionResult,
        redirectResult,
        redirectSessionId: adyenSessionId,
      }),
    );
    invalidateIfStale(surface, staleCart);
    return result;
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to confirm payment. Please try again.",
    };
  }
}
