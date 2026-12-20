import type { Cart, CreditCard, Payment, PaymentSession } from "@spree/sdk";
import { getCart, requireCartId } from "../cart";
import {
  type CheckoutPurchase,
  completeOrder,
  getCompletedOrder,
} from "../checkout/api";
import {
  latestCartTokens,
  type StorefrontContext,
  type WithCartTokens,
  withCartTokens,
} from "../context";
import { writeToCart } from "../internal/cart-write";
import {
  cartOptions,
  customerOptions,
  errorMessage,
} from "../internal/options";

export {
  PAYMENT_SOURCE_LOGOS,
  paymentSourceDetails,
  paymentSourceLogo,
} from "./source";

/** The cart a payment write went to, read back as it now stands. */
async function readBack(
  context: StorefrontContext,
  tokens: WithCartTokens["tokens"],
): Promise<Cart | null> {
  const current = withCartTokens(context, tokens);
  const { cart } = await getCart(current, { cartId: current.cartId });
  return cart;
}

/**
 * Opens a payment session with the gateway behind a payment method, for the
 * gateway's own form to collect the payment. `externalData` is passed to the
 * gateway as it is. Comes back with the cart, which a session can change
 * (a fee the method brings, say).
 */
export async function createPaymentSession(
  context: StorefrontContext,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
): Promise<WithCartTokens & { session: PaymentSession; cart: Cart | null }> {
  const { value: session, tokens } = await writeToCart(
    context,
    (cartId, current) =>
      context.client.carts.paymentSessions.create(
        cartId,
        {
          payment_method_id: paymentMethodId,
          ...(externalData && { external_data: externalData }),
        },
        cartOptions(current),
      ),
  );
  return { session, cart: await readBack(context, tokens), tokens };
}

/**
 * Brings an open payment session up to date with the gateway (after the cart
 * total changed, say). It keeps the gateway's session, and so its mounted
 * form, alive, where creating a new session would not.
 */
export async function updatePaymentSession(
  context: StorefrontContext,
  sessionId: string,
  params: { amount?: string; external_data?: Record<string, unknown> } = {},
): Promise<WithCartTokens & { session: PaymentSession; cart: Cart | null }> {
  const { value: session, tokens } = await writeToCart(
    context,
    (cartId, current) =>
      context.client.carts.paymentSessions.update(
        cartId,
        sessionId,
        params,
        cartOptions(current),
      ),
  );
  return { session, cart: await readBack(context, tokens), tokens };
}

/** Reads a payment session, to see whether it is still open after a failed completion, say. */
export async function getPaymentSession(
  context: StorefrontContext,
  sessionId: string,
): Promise<WithCartTokens & { session: PaymentSession }> {
  const { value: session, tokens } = await writeToCart(
    context,
    (cartId, current) =>
      context.client.carts.paymentSessions.get(
        cartId,
        sessionId,
        cartOptions(current),
      ),
  );
  return { session, tokens };
}

/** Completes a payment session once the gateway has taken the payment. */
export async function completePaymentSession(
  context: StorefrontContext,
  sessionId: string,
  params?: { session_result?: string; external_data?: Record<string, unknown> },
): Promise<WithCartTokens & { session: PaymentSession }> {
  const { value: session, tokens } = await writeToCart(
    context,
    (cartId, current) =>
      context.client.carts.paymentSessions.complete(
        cartId,
        sessionId,
        params,
        cartOptions(current),
      ),
  );
  return { session, tokens };
}

/**
 * Adds a payment for a method that takes no gateway session (check, cash on
 * delivery, bank transfer).
 */
export async function createPayment(
  context: StorefrontContext,
  paymentMethodId: string,
): Promise<WithCartTokens & { payment: Payment; cart: Cart | null }> {
  const { value: payment, tokens } = await writeToCart(
    context,
    (cartId, current) =>
      context.client.carts.payments.create(
        cartId,
        { payment_method_id: paymentMethodId },
        cartOptions(current),
      ),
  );
  return { payment, cart: await readBack(context, tokens), tokens };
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
  let tokens: WithCartTokens["tokens"];
  try {
    const { cart } = await getCart(context, { cartId });
    if (!cart) {
      const completedOrder = await getCompletedOrder(context, cartId).catch(
        () => null,
      );
      return { success: true, order: completedOrder, staleCart: false };
    }

    if (cart.current_step === "complete") {
      // The order-placed page loads the result itself.
      return { success: true, order: null, staleCart: false };
    }

    const { sessionId, sessionResult, redirectResult, redirectSessionId } =
      offsite;
    if (sessionId || redirectResult) {
      const required = await requireCartId(context);
      tokens = required.tokens;
      const session = await context.client.carts.paymentSessions.complete(
        required.cartId,
        sessionId ?? redirectSessionId ?? "",
        sessionId
          ? sessionResult
            ? { session_result: sessionResult }
            : undefined
          : { external_data: { redirect_result: redirectResult } },
        cartOptions(withCartTokens(context, tokens)),
      );
      if (session.status === "failed") {
        return {
          success: false,
          error: PAYMENT_FAILED,
          staleCart: false,
          tokens,
        };
      }
    }

    const result = await completeOrder(withCartTokens(context, tokens), cartId);
    return { ...result, tokens: latestCartTokens(tokens, result.tokens) };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(
        error,
        "Failed to confirm payment. Please try again.",
      ),
      staleCart: false,
      tokens,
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
