import type { PaymentMethod } from "@spree/sdk";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { resolveGatewayId } from "@/lib/utils/payment-gateway";

type StripeMethod = Pick<PaymentMethod, "type" | "public_preferences">;

/**
 * The publishable key of the Stripe account behind a payment method. A store
 * can run several Stripe accounts, each its own payment method, so the key
 * travels with the method the cart was offered: confirming an intent with
 * another account's key fails. A method without one is misconfigured in
 * Spree and cannot take a payment.
 */
export function stripePublishableKey(
  method?: StripeMethod | null,
): string | undefined {
  const key = method?.public_preferences.publishable_key;
  return typeof key === "string" && key !== "" ? key : undefined;
}

/**
 * The cart's first Stripe payment method that can load Stripe.js (one that
 * carries a publishable key), or, given a key, the one on that account.
 */
export function findStripeMethod<T extends StripeMethod>(
  methods?: T[] | null,
  publishableKey?: string,
): T | undefined {
  return methods?.find((method) => {
    if (resolveGatewayId(method.type) !== "stripe") return false;
    const key = stripePublishableKey(method);
    return publishableKey ? key === publishableKey : key !== undefined;
  });
}

const stripeByKey = new Map<string, Promise<Stripe | null>>();

/** Stripe.js for a publishable key, loaded once per key. */
export function getStripe(
  publishableKey: string | undefined,
): Promise<Stripe | null> {
  if (!publishableKey) return Promise.resolve(null);

  let stripe = stripeByKey.get(publishableKey);
  if (!stripe) {
    stripe = loadStripe(publishableKey);
    stripeByKey.set(publishableKey, stripe);
  }
  return stripe;
}
