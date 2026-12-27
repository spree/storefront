"use client";

import type {
  GatewayFormProps,
  PaymentResult,
  SavedCardPayment,
} from "@/lib/payments";
import { confirmWithSavedCard, StripePaymentForm } from "./StripePaymentForm";
import { stripePublishableKey } from "./stripe";

export { ExpressCheckoutButton as ExpressButton } from "./ExpressCheckoutButton";

function clientSecretOf(
  sessionData: Record<string, unknown>,
): string | undefined {
  const secret = sessionData.client_secret;
  return typeof secret === "string" && secret !== "" ? secret : undefined;
}

export function Form({ method, sessionData, onReady }: GatewayFormProps) {
  const clientSecret = clientSecretOf(sessionData);
  if (!clientSecret) return null;

  // Elements can't move to another intent, so a new secret needs a new form.
  return (
    <StripePaymentForm
      key={clientSecret}
      clientSecret={clientSecret}
      publishableKey={stripePublishableKey(method)}
      onReady={onReady}
    />
  );
}

export async function confirmSavedCard({
  method,
  sessionData,
  cardId,
  returnUrl,
}: SavedCardPayment): Promise<PaymentResult> {
  const clientSecret = clientSecretOf(sessionData);
  if (!clientSecret) throw new Error("The session has no Stripe client secret");

  return confirmWithSavedCard(
    stripePublishableKey(method),
    clientSecret,
    cardId,
    returnUrl,
  );
}
