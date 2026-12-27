// Importing this package adds the js.stripe.com script to the page by itself,
// one more reason nothing outside this folder may import it.
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { type GatewayMethod, gatewayForMethod } from "@/lib/payments";
import { publicPreference } from "@/lib/payments/public-preference";

/**
 * The publishable key of the Stripe account behind a payment method. A store
 * can run several Stripe accounts, each its own payment method, so the key
 * travels with the method the cart was offered: confirming an intent with
 * another account's key fails. A method without one is misconfigured in
 * Spree and cannot take a payment.
 */
export function stripePublishableKey(
  method?: GatewayMethod | null,
): string | undefined {
  return publicPreference(method, "publishable_key");
}

/**
 * The cart's first Stripe payment method that can load Stripe.js (one that
 * carries a publishable key), or, given a key, the one on that account.
 */
export function findStripeMethod<T extends GatewayMethod>(
  methods?: T[] | null,
  publishableKey?: string,
): T | undefined {
  return methods?.find(
    (method) =>
      gatewayForMethod(method)?.id === "stripe" &&
      (!publishableKey || stripePublishableKey(method) === publishableKey),
  );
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
