import type { Cart, CreditCard, Payment, PaymentSession } from "@spree/sdk";
import { getCart } from "../cart";
import {
  type CheckoutPurchase,
  completeOrder,
  getCompletedOrder,
} from "../checkout/api";
import type { StorefrontContext, WithCartTokens } from "../context";
import {
  cartOptions,
  customerOptions,
  errorMessage,
} from "../internal/options";
import { rememberUnrememberedCart } from "../internal/surface";

export {
  PAYMENT_SOURCE_LOGOS,
  paymentSourceDetails,
  paymentSourceLogo,
} from "./source";

/** The cart a payment write went to, read back as it now stands. */
async function readBack(
  context: StorefrontContext,
  cartId: string,
): Promise<Cart | null> {
  const { cart } = await getCart(context, { cartId });
  return cart;
}

// Every payment call names the cart the checkout page shows (`cartId`), never
// one resolved again from the context: the gateway's return URL carries that
// cart, and confirmation completes the session and the order on it.

/**
 * Opens a payment session with the gateway behind a payment method, for the
 * gateway's own form to collect the payment. `externalData` is passed to the
 * gateway as it is. Comes back with the cart, which a session can change
 * (a fee the method brings, say).
 */
export async function createPaymentSession(
  context: StorefrontContext,
  cartId: string,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
): Promise<WithCartTokens & { session: PaymentSession; cart: Cart | null }> {
  const session = await context.client.carts.paymentSessions.create(
    cartId,
    {
      payment_method_id: paymentMethodId,
      ...(externalData && { external_data: externalData }),
    },
    cartOptions(context),
  );
  const cart = await readBack(context, cartId);
  return {
    session,
    cart,
    tokens: await rememberUnrememberedCart(context, cart),
  };
}

/**
 * Brings an open payment session up to date with the gateway (after the cart
 * total changed, say). It keeps the gateway's session, and so its mounted
 * form, alive, where creating a new session would not.
 */
export async function updatePaymentSession(
  context: StorefrontContext,
  cartId: string,
  sessionId: string,
  params: { amount?: string; external_data?: Record<string, unknown> } = {},
): Promise<WithCartTokens & { session: PaymentSession; cart: Cart | null }> {
  const session = await context.client.carts.paymentSessions.update(
    cartId,
    sessionId,
    params,
    cartOptions(context),
  );
  const cart = await readBack(context, cartId);
  return {
    session,
    cart,
    tokens: await rememberUnrememberedCart(context, cart),
  };
}

/** Reads a payment session, to see whether it is still open after a failed completion, say. */
export async function getPaymentSession(
  context: StorefrontContext,
  cartId: string,
  sessionId: string,
): Promise<WithCartTokens & { session: PaymentSession }> {
  const session = await context.client.carts.paymentSessions.get(
    cartId,
    sessionId,
    cartOptions(context),
  );
  return { session };
}

/** Completes a payment session once the gateway has taken the payment. */
export async function completePaymentSession(
  context: StorefrontContext,
  cartId: string,
  sessionId: string,
  params?: { session_result?: string; external_data?: Record<string, unknown> },
): Promise<WithCartTokens & { session: PaymentSession }> {
  const session = await context.client.carts.paymentSessions.complete(
    cartId,
    sessionId,
    params,
    cartOptions(context),
  );
  return { session };
}

/**
 * Adds a payment for a method that takes no gateway session (check, cash on
 * delivery, bank transfer).
 */
export async function createPayment(
  context: StorefrontContext,
  cartId: string,
  paymentMethodId: string,
): Promise<WithCartTokens & { payment: Payment; cart: Cart | null }> {
  const payment = await context.client.carts.payments.create(
    cartId,
    { payment_method_id: paymentMethodId },
    cartOptions(context),
  );
  const cart = await readBack(context, cartId);
  return {
    payment,
    cart,
    tokens: await rememberUnrememberedCart(context, cart),
  };
}

/** What the gateway handed back to the return URL of an offsite payment. */
export interface OffsitePaymentReturn {
  /** The payment session the shopper paid in. */
  sessionId?: string;
  /** The gateway's verdict on that session, passed on as it is. */
  sessionResult?: string;
  /** A redirect result the gateway appended to the return URL (Adyen's). */
  redirectResult?: string;
  /** The session a redirect result belongs to. */
  redirectSessionId?: string;
}

/** What confirming an offsite payment came to; `staleCart` as for `completeOrder`. */
export type ConfirmPaymentResult = WithCartTokens & { staleCart: boolean } & (
    | { success: true; order: CheckoutPurchase | null }
    | { success: false; error: string }
  );

const PAYMENT_FAILED = "Payment was not successful. Please try again.";

/**
 * Completes the payment and places the order when the shopper comes back from
 * an offsite payment step (a redirect to the gateway, 3D Secure).
 *
 * A cart that is gone was most likely completed meanwhile (by a webhook
 * handler, say), so the order is looked up and counts as success; one that is
 * already complete needs nothing more. A payment session the gateway reports
 * failed stops here.
 */
export async function confirmPaymentAndComplete(
  context: StorefrontContext,
  cartId: string,
  offsite: OffsitePaymentReturn = {},
): Promise<ConfirmPaymentResult> {
  try {
    const { cart } = await getCart(context, { cartId });
    if (!cart) {
      const completedOrder = await getCompletedOrder(context, cartId).catch(
        () => null,
      );
      // Neither the cart nor an order it became could be read: the cart may
      // still be open, so report a failure to retry rather than a placed order.
      if (!completedOrder) {
        return {
          success: false,
          error:
            "Couldn't confirm your order yet. Please try again in a moment.",
          staleCart: false,
        };
      }
      return { success: true, order: completedOrder, staleCart: false };
    }

    if (cart.current_step === "complete") {
      // The order-placed page loads the result itself.
      return { success: true, order: null, staleCart: false };
    }

    const { sessionId, sessionResult, redirectResult, redirectSessionId } =
      offsite;
    if (sessionId || redirectResult) {
      // The session belongs to the cart read above and placed below, so it is
      // completed on that cart, with the same credentials.
      const session = await context.client.carts.paymentSessions.complete(
        cartId,
        // A redirect result belongs to the gateway session the return URL
        // names; an empty `sessionId` does not count as one.
        sessionId ? sessionId : (redirectSessionId ?? ""),
        sessionId
          ? sessionResult
            ? { session_result: sessionResult }
            : undefined
          : { external_data: { redirect_result: redirectResult } },
        cartOptions(context),
      );
      if (session.status === "failed") {
        return {
          success: false,
          error: PAYMENT_FAILED,
          staleCart: false,
        };
      }
    }

    return await completeOrder(context, cartId);
  } catch (error) {
    return {
      success: false,
      error: errorMessage(
        error,
        "Failed to confirm payment. Please try again.",
      ),
      staleCart: false,
    };
  }
}

/** The signed-in customer's saved cards. */
export async function listCreditCards(
  context: StorefrontContext,
): Promise<{ data: CreditCard[] }> {
  return context.client.customer.creditCards.list(
    undefined,
    customerOptions(context),
  );
}

/** Deletes one of the signed-in customer's saved cards. */
export async function deleteCreditCard(
  context: StorefrontContext,
  id: string,
): Promise<void> {
  await context.client.customer.creditCards.delete(
    id,
    customerOptions(context),
  );
}
