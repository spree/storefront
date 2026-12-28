"use client";

import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";
import type { CurrencyCode } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CircleAlert } from "@/components/ui/icons";
import type { ApprovalOutcome, GatewayFormHandle } from "@/lib/payments";

/**
 * The PayPal buttons a store offers. Each pays through the same PayPal order
 * and is shown only when PayPal says the buyer is eligible for it. PayPal's
 * all-eligible component would also offer methods that send the buyer to
 * their bank, which the PayPal gateway does not support.
 */
export const PAYPAL_FUNDING_SOURCES = [
  "paypal",
  "paylater",
  "venmo",
  "card",
] as const;

/**
 * The buttons PayPal leaves out unless asked for: Pay Later outside the US,
 * and Venmo. Each still shows only for buyers PayPal finds eligible.
 */
export const PAYPAL_ENABLE_FUNDING = ["paylater", "venmo"] as const;

interface PayPalPaymentFormProps {
  paypalOrderId: string;
  /** The client id that created the order, from the payment session. */
  clientId: string;
  /** The order's intent, from the payment session; the SDK must match it. */
  intent: string;
  currency: CurrencyCode;
  onReady: (handle: GatewayFormHandle) => void;
  /** Called when the PayPal popup opens on the order, before the buyer sees it. */
  onOpen?: () => void;
  /**
   * Called when user approves payment in the PayPal popup. On `restart`,
   * PayPal declined the chosen funding source and the buyer picks another in
   * the same popup; on `failed`, a new session may have been started.
   */
  onApproved: () => Promise<ApprovalOutcome>;
}

export function PayPalPaymentForm({
  paypalOrderId,
  clientId,
  intent,
  currency,
  onReady,
  onOpen,
  onApproved,
}: PayPalPaymentFormProps) {
  const t = useTranslations("checkout");
  const [error, setError] = useState<string | null>(null);
  const approvedRef = useRef(false);
  const [approvedForUI, setApprovedForUI] = useState(false);

  // For PayPal, confirmPayment is called by the checkout page's "Place Order"
  // button. If the user already approved via the popup, resolve immediately.
  // Otherwise return an error telling them to use the PayPal button.
  const confirmPayment = useCallback(
    async (_returnUrl: string): Promise<{ error?: string }> => {
      if (approvedRef.current) {
        return {};
      }
      return { error: t("paypalApproveFirst") };
    },
    [t],
  );

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const confirmPaymentRef = useRef(confirmPayment);
  confirmPaymentRef.current = confirmPayment;

  useEffect(() => {
    onReadyRef.current({
      confirmPayment: (returnUrl) => confirmPaymentRef.current(returnUrl),
    });
  }, []);

  // Stable ref for onApproved to avoid re-renders of PayPalButtons
  const onApprovedRef = useRef(onApproved);
  onApprovedRef.current = onApproved;
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  return (
    <div>
      <PayPalScriptProvider
        options={{
          clientId,
          currency: currency.toUpperCase(),
          intent: intent.toLowerCase(),
          enableFunding: [...PAYPAL_ENABLE_FUNDING],
        }}
      >
        <div className="flex flex-col gap-2">
          {/* A button renders nothing when PayPal finds the buyer ineligible
              for its funding source. */}
          {PAYPAL_FUNDING_SOURCES.map((fundingSource) => (
            <PayPalButtons
              key={fundingSource}
              fundingSource={fundingSource}
              style={{
                shape: "rect",
                layout: "vertical",
                ...(fundingSource === "paypal" || fundingSource === "paylater"
                  ? { color: "gold" as const }
                  : {}),
              }}
              createOrder={async () => {
                onOpenRef.current?.();
                return paypalOrderId;
              }}
              onApprove={async (_data, actions) => {
                approvedRef.current = true;
                setApprovedForUI(true);
                setError(null);
                // Complete the payment directly — no need for the user to
                // click "Place Order" again.
                const outcome = await onApprovedRef.current();
                if (outcome === "completed") return;

                approvedRef.current = false;
                setApprovedForUI(false);
                if (outcome === "restart") {
                  setError(t("paypalChooseAnother"));
                  await actions.restart();
                }
              }}
              onError={(err) => {
                const msg =
                  err instanceof Error ? err.message : t("paypalError");
                setError(msg);
              }}
              onCancel={() => {
                setError(t("paypalCancelled"));
              }}
            />
          ))}
        </div>
      </PayPalScriptProvider>

      {approvedForUI && (
        <p className="mt-3 text-center text-sm font-light text-muted-foreground">
          {t("paypalApproved")}
        </p>
      )}

      {error && (
        <Alert variant="destructive" className="mt-3">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
