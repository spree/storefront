"use client";

import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CircleAlert } from "@/components/ui/icons";
import type {
  BillingDetails,
  GatewayFormHandle,
  PaymentResult,
} from "@/lib/payments";
import { STRIPE_APPEARANCE, STRIPE_FONTS } from "./appearance";
import { stripeBillingDetails } from "./billing-details";
import { getStripe } from "./stripe";

interface StripePaymentFormProps {
  clientSecret: string;
  /** The key of the Stripe account behind the chosen payment method. */
  publishableKey: string | undefined;
  onReady: (handle: GatewayFormHandle) => void;
}

function StripePaymentFormInner({
  onReady,
}: {
  onReady: (handle: GatewayFormHandle) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);

  const confirmPayment = useCallback(
    async (returnUrl: string, billing: BillingDetails) => {
      if (!stripe || !elements) {
        return { error: "Stripe has not loaded yet" };
      }

      setError(null);

      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
          payment_method_data: {
            billing_details: stripeBillingDetails(billing),
          },
        },
        redirect: "if_required",
      });

      if (result.error) {
        const message =
          result.error.message || "An error occurred during payment.";
        setError(message);
        return { error: message };
      }

      return {};
    },
    [stripe, elements],
  );

  useEffect(() => {
    if (stripe && elements) {
      onReady({ confirmPayment });
    }
  }, [stripe, elements, confirmPayment, onReady]);

  return (
    <div>
      <PaymentElement
        options={{
          layout: "tabs",
          // No Link: its "save my information" sign-up box crowds the
          // checkout. Express checkout still offers Link as a wallet.
          wallets: { link: "never" },
          // Checkout has the billing address already; confirmPayment sends it.
          fields: { billingDetails: { address: "never" } },
        }}
      />
      {error && (
        <Alert variant="destructive" className="mt-3">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

export function StripePaymentForm({
  clientSecret,
  publishableKey,
  onReady,
}: StripePaymentFormProps) {
  return (
    <Elements
      stripe={getStripe(publishableKey)}
      options={{
        clientSecret,
        appearance: STRIPE_APPEARANCE,
        fonts: STRIPE_FONTS,
      }}
    >
      <StripePaymentFormInner onReady={onReady} />
    </Elements>
  );
}

/**
 * Confirm payment with a saved card (no Elements/PaymentElement needed).
 */
export async function confirmWithSavedCard(
  publishableKey: string | undefined,
  clientSecret: string,
  paymentMethodId: string,
  returnUrl: string,
): Promise<PaymentResult> {
  const stripe = await getStripe(publishableKey);
  if (!stripe) {
    return { error: "Stripe has not loaded yet" };
  }

  const result = await stripe.confirmCardPayment(clientSecret, {
    payment_method: paymentMethodId,
    return_url: returnUrl,
  });

  if (result.error) {
    return {
      error: result.error.message || "An error occurred during payment.",
    };
  }

  return {};
}
