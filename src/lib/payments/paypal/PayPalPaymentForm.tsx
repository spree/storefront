"use client";

import {
  type OnErrorData,
  PayLaterOneTimePaymentButton,
  PayPalGuestPaymentButton,
  PayPalOneTimePaymentButton,
  PayPalProvider,
  useEligibleMethods,
  VenmoOneTimePaymentButton,
} from "@paypal/react-paypal-js/sdk-v6";
import type { CurrencyCode } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CircleAlert, Loader2 } from "@/components/ui/icons";
import type { ApprovalOutcome, GatewayFormHandle } from "@/lib/payments";

/**
 * The PayPal buttons a store offers, in the order they are shown. Each pays
 * through the same PayPal order. PayPal's all-eligible component would also
 * offer methods that send the buyer to their bank, which the PayPal gateway
 * does not support, so the list is explicit.
 *
 * `card` is PayPal's guest card flow, where the buyer types their card into
 * PayPal's window. It is not `advanced_cards`, the card fields hosted in our
 * own page, which is a separate integration.
 */
export const PAYPAL_FUNDING_SOURCES = [
  "paypal",
  "paylater",
  "venmo",
  "card",
] as const;

export type PayPalFundingSource = (typeof PAYPAL_FUNDING_SOURCES)[number];

/**
 * The SDK components behind those buttons. The v6 SDK downloads only what it
 * is asked for, so this list is what PayPal costs the checkout page: card
 * fields, Apple Pay and Pay Later messaging stay unloaded until something
 * renders them.
 */
export const PAYPAL_SDK_COMPONENTS = [
  "paypal-payments",
  "venmo-payments",
  "paypal-guest-payments",
] as const;

interface PayPalPaymentFormProps {
  paypalOrderId: string;
  /** The client id that created the order, from the payment session. */
  clientId: string;
  /** The order's intent, from the payment session; the SDK must match it. */
  intent: string;
  /**
   * Which PayPal the session belongs to, from the payment session. The SDK
   * loads from a different host for each, and these credentials work on one
   * of them only.
   */
  environment: "sandbox" | "production";
  /** The BN code crediting the payment, from the payment session. */
  partnerAttributionId?: string;
  currency: CurrencyCode;
  onReady: (handle: GatewayFormHandle) => void;
  /** Called when the PayPal popup opens on the order, before the buyer sees it. */
  onOpen?: () => void;
  /**
   * Called when user approves payment in the PayPal popup. On `restart`,
   * PayPal declined the chosen funding source and the buyer picks another; on
   * `failed`, a new session may have been started.
   */
  onApproved: () => Promise<ApprovalOutcome>;
}

interface ButtonsProps {
  orderId: string;
  currency: CurrencyCode;
  onOpen?: () => void;
  onApprove: () => Promise<void>;
  onCancel: () => void;
  onError: (error: OnErrorData) => void;
}

/**
 * The buttons the shopper is eligible for.
 *
 * Eligibility is asked for here rather than left to the buttons: a v6 button
 * renders whether or not the shopper can use it, so asking first is what keeps
 * a Venmo button away from a shopper who has no Venmo.
 */
function EligibleButtons({
  orderId,
  currency,
  onOpen,
  onApprove,
  onCancel,
  onError,
}: ButtonsProps) {
  const t = useTranslations("checkout");
  // Asking for eligibility is also what puts it in the provider's context,
  // which is where the Pay Later button reads the product and country code
  // PayPal requires of it. Dropping this call does not only ungate the
  // buttons: it leaves that one rendering without its financing terms.
  const { eligiblePaymentMethods, isLoading, error } = useEligibleMethods({
    payload: { currencyCode: currency.toUpperCase() },
  });

  // Checked before isLoading, which the hook leaves true when the SDK itself
  // failed to load: it watches its own fetch for errors, not the script's, so
  // the spinner below would never stop.
  if (error) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertDescription>{t("paypalError")}</AlertDescription>
      </Alert>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2
          aria-hidden="true"
          className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none"
        />
      </div>
    );
  }

  // Opening the session's order rather than creating one, and `createOrder` is
  // what tells checkout the window is opening.
  const session = {
    createOrder: async () => {
      onOpen?.();
      return { orderId };
    },
    onApprove,
    onCancel,
    onError,
  } as const;

  const eligible = (fundingSource: PayPalFundingSource) =>
    eligiblePaymentMethods?.isEligible(fundingSource) ?? false;

  return (
    <div className="paypal-buttons flex flex-col gap-2">
      {eligible("paypal") && <PayPalOneTimePaymentButton {...session} />}
      {eligible("paylater") && <PayLaterOneTimePaymentButton {...session} />}
      {eligible("venmo") && <VenmoOneTimePaymentButton {...session} />}
      {eligible("card") && <PayPalGuestPaymentButton {...session} />}
    </div>
  );
}

export function PayPalPaymentForm({
  paypalOrderId,
  clientId,
  environment,
  partnerAttributionId,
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

  const onApprovedRef = useRef(onApproved);
  onApprovedRef.current = onApproved;

  const handleApprove = useCallback(async () => {
    approvedRef.current = true;
    setApprovedForUI(true);
    setError(null);
    // Complete the payment directly — no need for the user to click
    // "Place Order" again.
    const outcome = await onApprovedRef.current();
    if (outcome === "completed") return;

    approvedRef.current = false;
    setApprovedForUI(false);
    if (outcome === "restart") {
      // v5 reopened PayPal's window in place through `actions.restart()`. A v6
      // session offers start, cancel and destroy only, so the shopper is asked
      // to choose again: the session is still open, and any button below pays
      // the same PayPal order.
      setError(t("paypalChooseAnother"));
    }
  }, [t]);

  // PayPal answers with its own error object, not an Error, and says whether
  // the shopper can carry on: a recoverable one leaves the session payable, so
  // it reads as "choose another way" rather than a dead end.
  const handleError = useCallback(
    (err: OnErrorData) => {
      if (err?.isRecoverable) {
        setError(t("paypalChooseAnother"));
        return;
      }
      setError(err?.message || t("paypalError"));
    },
    [t],
  );

  const handleCancel = useCallback(() => {
    setError(t("paypalCancelled"));
  }, [t]);

  return (
    <div>
      <PayPalProvider
        clientId={clientId}
        environment={environment}
        components={[...PAYPAL_SDK_COMPONENTS]}
        pageType="checkout"
        partnerAttributionId={partnerAttributionId}
      >
        <EligibleButtons
          orderId={paypalOrderId}
          currency={currency}
          onOpen={onOpen}
          onApprove={handleApprove}
          onCancel={handleCancel}
          onError={handleError}
        />
      </PayPalProvider>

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
