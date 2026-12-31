"use client";

import { GatewayUnavailable } from "@/components/checkout/GatewayUnavailable";
import type { GatewayFormProps } from "@/lib/payments";
import { PayPalPaymentForm } from "./PayPalPaymentForm";
import { paypalSessionOptions } from "./session";

export function Form({
  sessionData,
  currency,
  onReady,
  onOpen,
  onApproved,
}: GatewayFormProps) {
  const session = paypalSessionOptions(sessionData);
  if (!session) return <GatewayUnavailable />;

  // The buttons pay one PayPal order, so a new order needs a new form.
  return (
    <PayPalPaymentForm
      key={session.orderId}
      paypalOrderId={session.orderId}
      clientId={session.clientId}
      intent={session.intent}
      environment={session.environment}
      partnerAttributionId={session.partnerAttributionId}
      currency={currency}
      onReady={onReady}
      onOpen={onOpen}
      onApproved={onApproved}
    />
  );
}
