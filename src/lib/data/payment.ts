"use server";

import type { Cart, Order, OrderGroup } from "@spree/sdk";
import { updateTag } from "next/cache";
import { CART_CHANGED, isCheckoutComplete, refusalCode } from "@/lib/checkout";
import {
  CART_MISMATCH_MESSAGE,
  getCartOptions,
  getClient,
  holdsAnotherCart,
  requireCartId,
} from "@/lib/spree";
import { isCartGone } from "@/lib/utils/cart-gone";
import { getCart } from "./cart";
import { getCompletedOrder } from "./checkout";
import { requestCartCompletion } from "./complete-cart";
import { actionResult } from "./utils";

/**
 * Asks Spree for a payment or a payment session. Spree taxes a company's cart again
 * first, as a colleague may have changed its tax details, and refuses with
 * `cart_changed` when that moves the total. The cart with the new total then
 * comes along, for checkout to show before the buyer pays.
 */
async function askForPayment<T extends Record<string, unknown>>(
  cartId: string,
  fn: () => Promise<T>,
  fallbackMessage: string,
) {
  const result = await actionResult(fn, fallbackMessage);
  if (result.success || result.code !== CART_CHANGED) return result;
  const changedCart = await getCart(await requireCartId(cartId)).catch(
    () => null,
  );
  updateTag("checkout");
  return { ...result, changedCart };
}

export async function createCheckoutPaymentSession(
  cartId: string,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
) {
  return askForPayment(
    cartId,
    async () => {
      const options = await getCartOptions();
      const id = await requireCartId(cartId);
      const session = await getClient().carts.paymentSessions.create(
        id,
        {
          payment_method_id: paymentMethodId,
          ...(externalData && { external_data: externalData }),
        },
        options,
      );
      // Read back the cart the write went to, not the one the client named.
      const cart = await getCart(id);
      updateTag("checkout");
      return { session, cart };
    },
    "Failed to create payment session",
  );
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
  return askForPayment(
    cartId,
    async () => {
      const options = await getCartOptions();
      const id = await requireCartId(cartId);
      const session = await getClient().carts.paymentSessions.update(
        id,
        sessionId,
        params,
        options,
      );
      // Read back the cart the write went to, not the one the client named.
      const cart = await getCart(id);
      updateTag("checkout");
      return { session, cart };
    },
    "Failed to update payment session",
  );
}

/**
 * Creates a direct payment for non-session payment methods
 * (e.g. Check, Cash on Delivery, Bank Transfer).
 */
export async function createDirectPayment(
  cartId: string,
  paymentMethodId: string,
) {
  return askForPayment(
    cartId,
    async () => {
      const options = await getCartOptions();
      const id = await requireCartId(cartId);
      const payment = await getClient().carts.payments.create(
        id,
        { payment_method_id: paymentMethodId },
        options,
      );
      // Read back the cart the write went to, not the one the client named.
      const cart = await getCart(id);
      updateTag("checkout");
      return { payment, cart };
    },
    "Failed to create payment",
  );
}

/** Reads a payment session, e.g. to see whether it is still open after a failed completion. */
export async function getCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const session = await getClient().carts.paymentSessions.get(
      id,
      sessionId,
      options,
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
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const session = await getClient().carts.paymentSessions.complete(
      id,
      sessionId,
      params,
      options,
    );
    updateTag("checkout");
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
export async function completeCheckoutOrder(cartId: string) {
  // A tab left open on a cart the shopper has replaced places no order.
  if (await holdsAnotherCart(cartId)) {
    return { success: false as const, error: CART_MISMATCH_MESSAGE };
  }
  // Never the token of a replaced cart, also once this browser holds none.
  return completeCart(cartId, await getCartOptions());
}

/** Completes the cart as whoever `options` says, whichever cart this browser holds. */
async function completeCart(
  cartId: string,
  options: Awaited<ReturnType<typeof getCartOptions>>,
) {
  try {
    const order: Order | OrderGroup = await requestCartCompletion(
      getClient(),
      cartId,
      options,
    );
    updateTag("checkout");
    updateTag("cart");
    return { success: true as const, order };
  } catch (error: unknown) {
    if (error && typeof error === "object" && "status" in error) {
      const status = (error as { status: number }).status;
      if (status === 403 || status === 422) {
        // Order already completed — try to fetch it so the thank-you page
        // can cache and display it without a second round-trip.
        const completedOrder = await getCompletedOrder(cartId).catch(
          () => null,
        );
        updateTag("checkout");
        updateTag("cart");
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
        if (!completedOrder && (await holdsAnotherCart(cartId))) {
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
  try {
    let cart: Cart | null = null;
    let unreadable = false;
    try {
      cart = await getClient().carts.get(cartId, await getCartOptions(cartId));
    } catch (error) {
      unreadable = !isCartGone(error);
    }
    if (!cart) {
      // Cart not found — the order may already be completed (e.g. by webhook).
      // Try fetching it as a completed order before giving up.
      const completedOrder = await getCompletedOrder(cartId).catch(() => null);
      // Another cart's token cannot read this one, so nothing found here is
      // no sign that the order was placed.
      if (!completedOrder && (await holdsAnotherCart(cartId))) {
        return { success: false, error: CART_MISMATCH_MESSAGE };
      }
      // Nor is a cart that could not be read, such as while Spree is down.
      if (!completedOrder && unreadable) {
        return {
          success: false,
          error:
            "Couldn't confirm your order yet. Please try again in a moment.",
        };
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
      const options = await getCartOptions(cartId);
      const completeResult = await getClient().carts.paymentSessions.complete(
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
      const options = await getCartOptions(cartId);
      const completeResult = await getClient().carts.paymentSessions.complete(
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

    // Only a payment made for this cart completes it after another one
    // replaced it.
    const result =
      sessionId || redirectResult
        ? await completeCart(cartId, await getCartOptions(cartId))
        : await completeCheckoutOrder(cartId);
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
