import type { PaymentMethodCreateParams } from "@stripe/stripe-js";
import type { BillingDetails } from "@/lib/payments";

/**
 * The cart's billing details as Stripe takes them. The Payment Element hides
 * its address fields, and Stripe.js then refuses to confirm when any of them
 * is left out, so a blank one is sent as an empty string.
 */
export function stripeBillingDetails({
  address,
  email,
}: BillingDetails): PaymentMethodCreateParams.BillingDetails {
  // Checkout saves the address before paying. Without one Stripe.js refuses to
  // confirm, so nothing is charged.
  if (!address) return email ? { email } : {};

  const name = [address.first_name, address.last_name]
    .filter(Boolean)
    .join(" ");

  return {
    ...(name && { name }),
    ...(email && { email }),
    ...(address.phone && { phone: address.phone }),
    address: {
      line1: address.address1 ?? "",
      line2: address.address2 ?? "",
      city: address.city ?? "",
      state: address.state_code || address.state_name || "",
      postal_code: address.postal_code ?? "",
      country: address.country_code,
    },
  };
}
