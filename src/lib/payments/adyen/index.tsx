"use client";

import { useTranslations } from "next-intl";
import { GatewayUnavailable } from "@/components/checkout/GatewayUnavailable";
import type { GatewayFormProps } from "@/lib/payments";
import { sessionString } from "../session-string";
import { AdyenPaymentForm } from "./AdyenPaymentForm";
import { adyenMinorUnits, adyenSessionOptions } from "./session";

export function Form({
  sessionData,
  amountDue,
  currency,
  onReady,
  onBeforeSubmit,
  onApproved,
  onFailed,
  onShopperAction,
}: GatewayFormProps) {
  const t = useTranslations("checkout");
  const session = adyenSessionOptions(sessionData);
  if (!session) return <GatewayUnavailable />;

  // Adyen's session opens unpayable: Spree makes it payable at the amount it
  // holds, and Drop-in pays it with the session data that comes back.
  const makePayable = async (): Promise<string> => {
    const data = await onBeforeSubmit({ submit: true });
    const payable = sessionString(data, "session_data");
    if (!payable) throw new Error(t("failedToInitPayment"));
    return payable;
  };

  // Drop-in can't move to another session, so a new one needs a new form.
  return (
    <AdyenPaymentForm
      key={session.sessionId}
      sessionId={session.sessionId}
      sessionData={session.sessionData}
      clientKey={session.clientKey}
      environment={session.environment}
      amount={
        amountDue
          ? { value: adyenMinorUnits(amountDue, currency), currency }
          : undefined
      }
      onReady={onReady}
      onBeforeSubmit={makePayable}
      onApproved={onApproved}
      onFailed={onFailed}
      onShopperAction={onShopperAction}
    />
  );
}
