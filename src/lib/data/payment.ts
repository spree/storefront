"use server";

import type { Order, OrderGroup } from "@spree/sdk";
import { updateTag } from "next/cache";
import { isCheckoutComplete, refusalCode } from "@/lib/checkout";
import {
  CART_MISMATCH_MESSAGE,
  cacheTagSuffix,
  getCartOptions,
  getClientForSurface,
  holdsAnotherCart,
  requireCartId,
  type Surface,
} from "@/lib/spree";
import { getCart } from "./cart";
import {
  getCompletedOrder,
  resolveSurfaceForCart,
  resolveSurfaceForCartVerified,
} from "./checkout";
import { requestCartCompletion } from "./complete-cart";
import { actionResult } from "./utils";

function checkoutTag(surface: Surface): string {
  return `checkout${cacheTagSuffix(surface)}`;
}

function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

export async function createCheckoutPaymentSession(
  cartId: string,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface, cartId);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.create(
      id,
      {
        payment_method_id: paymentMethodId,
        ...(externalData && { external_data: externalData }),
      },
      options,
    );
    // Read back the cart the write went to, not the one the client named.
    const cart = await getCart(id, surface);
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
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface, cartId);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.update(id, sessionId, params, options);
    // Read back the cart the write went to, not the one the client named.
    const cart = await getCart(id, surface);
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
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface, cartId);
    const payment = await getClientForSurface(surface).carts.payments.create(
      id,
      { payment_method_id: paymentMethodId },
      options,
    );
    // Read back the cart the write went to, not the one the client named.
    const cart = await getCart(id, surface);
    updateTag(checkoutTag(surface));
    return { payment, cart };
  }, "Failed to create payment");
}

/** Reads a payment session, e.g. to see whether it is still open after a failed completion. */
export async function getCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface, cartId);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.get(id, sessionId, options);
    return { session };
  }, "Failed to load payment session");
}

export async function completeCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
  params?: { session_result?: string; external_data?: Record<string, unknown> },
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface, cartId);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.complete(id, sessionId, params, options);
    updateTag(checkoutTag(surface));
    return { session };
  }, "Failed to complete payment session");
}

/**
 * Completes the order. A 403 means the cart was already completed (e.g. by a
 * webhook handler), so it counts as success unless this browser holds another
 * cart, whose token Spree refuses the same way. A 422 counts as success only when
 * the order exists: it is also how the API refuses a cart that cannot be
 * placed (out of stock, undeliverable), and that refusal must reach the buyer.
 *
 * When the order was already completed (403/422), fetch it from the API
 * so the caller always gets the order data for caching on the thank-you page.
 *
 * A marketplace cart splits across sellers, so completion answers with an
 * OrderGroup rather than a single Order. Both come back untouched — the group
 * is what the customer bought, and taking one order out of it would drop the
 * other sellers' items from the confirmation.
 *
 * Either way the order is fetched so the caller has it to cache for the
 * thank-you page.
 */
export async function completeCheckoutOrder(
  cartId: string,
  knownSurface?: Surface,
) {
  const surface = knownSurface ?? (await resolveSurfaceForCart(cartId));
  // A tab left open on a cart the shopper has replaced places no order.
  if (await holdsAnotherCart(surface, cartId)) {
    return { success: false as const, error: CART_MISMATCH_MESSAGE };
  }
  // Never the token of a replaced cart, also once this browser holds none.
  return completeCart(cartId, surface, await getCartOptions(surface));
}

/** Completes the cart as whoever `options` says, whichever cart this browser holds. */
async function completeCart(
  cartId: string,
  surface: Surface,
  options: Awaited<ReturnType<typeof getCartOptions>>,
) {
  try {
    const order: Order | OrderGroup = await requestCartCompletion(
      getClientForSurface(surface),
      cartId,
      options,
    );
    updateTag(checkoutTag(surface));
    updateTag(cartTag(surface));
    return { success: true as const, order };
  } catch (error: unknown) {
    if (error && typeof error === "object" && "status" in error) {
      const status = (error as { status: number }).status;
      if (status === 403 || status === 422) {
        // Order already completed — try to fetch it so the thank-you page
        // can cache and display it without a second round-trip.
        const completedOrder = await getCompletedOrder(cartId, surface).catch(
          () => null,
        );
        updateTag(checkoutTag(surface));
        updateTag(cartTag(surface));
        if (status === 422 && !completedOrder) {
          return {
            success: false as const,
            error:
              error instanceof Error
                ? error.message
                : "Failed to complete order",
            code: refusalCode(error),
          };
        }
        // A 403 can also refuse the token of another cart this browser holds,
        // which is no sign that the order was placed.
        if (!completedOrder && (await holdsAnotherCart(surface, cartId))) {
          return { success: false as const, error: CART_MISMATCH_MESSAGE };
        }
        return { success: true as const, order: completedOrder };
      }
    }
    return {
      success: false as const,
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
    const cart = await getCart(cartId, surface);
    if (!cart) {
      // Cart not found — the order may already be completed (e.g. by webhook).
      // Try fetching it as a completed order before giving up.
      const completedOrder = await getCompletedOrder(cartId, surface).catch(
        () => null,
      );
      // Another cart's token cannot read this one, so nothing found here is
      // no sign that the order was placed.
      if (!completedOrder && (await holdsAnotherCart(surface, cartId))) {
        return { success: false, error: CART_MISMATCH_MESSAGE };
      }
      return { success: true, order: completedOrder };
    }

    if (isCheckoutComplete(cart)) {
      // Already complete — the thank-you page loads the result itself.
      return { success: true, order: null };
    }

    // The payment belongs to the cart just read, whichever cart the browser
    // holds now: a signed-in shopper can finish one after opening another.
    if (sessionId) {
      const options = await getCartOptions(surface, cartId);
      const completeResult = await getClientForSurface(
        surface,
      ).carts.paymentSessions.complete(
        cart.id,
        sessionId,
        sessionResult ? { session_result: sessionResult } : undefined,
        options,
      );
      if (completeResult.status === "failed") {
        return {
          success: false,
          error: "Payment was not successful. Please try again.",
        };
      }
    } else if (redirectResult) {
      // Adyen redirect flow: redirectResult is appended by Adyen to the return URL.
      // Pass it to the backend which resolves the session and processes the redirect.
      const options = await getCartOptions(surface, cartId);
      const completeResult = await getClientForSurface(
        surface,
      ).carts.paymentSessions.complete(
        cart.id,
        adyenSessionId ?? "",
        {
          external_data: {
            redirect_result: redirectResult,
          },
        },
        options,
      );
      if (completeResult.status === "failed") {
        return {
          success: false,
          error: "Payment was not successful. Please try again.",
        };
      }
    }

    // Pass the verified surface so completion doesn't re-resolve from the
    // (possibly cleared) cookie. Only a payment made for this cart completes
    // it after another one replaced it.
    const result =
      sessionId || redirectResult
        ? await completeCart(
            cartId,
            surface,
            await getCartOptions(surface, cartId),
          )
        : await completeCheckoutOrder(cartId, surface);
    if (result.success) {
      return { success: true, order: result.order };
    }
    return { success: false, error: result.error };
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
