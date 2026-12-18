"use client";

import type { CurrencyCode } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CircleAlert } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import "@adyen/adyen-web/styles/adyen.css";
import { ADYEN_CARD_FIELD_STYLES } from "@/components/checkout/payment-theme";
import {
  adyenClientKey,
  resolveAdyenEnvironment,
} from "@/lib/utils/payment-gateway";

/**
 * The Drop-in components the storefront registers. No gift card: a session
 * is paid in one payment, and a partial gift card payment never settles.
 */
export const ADYEN_DROPIN_COMPONENTS = [
  "Card",
  "GooglePay",
  "ApplePay",
  "PayPal",
  "Klarna",
  "Bancontact",
  "Redirect",
] as const;

/** Steps Drop-in shows inside the form for the shopper to complete. */
const SHOPPER_ACTIONS = new Set([
  "3DS2 challenge iframe loaded",
  "qr-code-loaded",
  "voucher-presented",
]);

export interface AdyenPaymentFormHandle {
  confirmPayment: (returnUrl: string) => Promise<{ error?: string }>;
  fetchUpdates: () => Promise<void>;
}

interface AdyenPaymentFormProps {
  sessionId: string;
  sessionData: string;
  /** The session's client key; the environment variable is the fallback. */
  clientKey?: string;
  /** The session's environment, "test" or "live". */
  environment?: unknown;
  /** The amount due, which Drop-in shows; updated in place. */
  amount?: { value: number; currency: CurrencyCode };
  onReady: (handle: AdyenPaymentFormHandle) => void;
  /**
   * Makes the session payable through Spree before Drop-in pays it, and
   * answers with the session data to pay it with.
   */
  onBeforeSubmit: () => Promise<string>;
  /** Called when Adyen sessions flow completes payment successfully. */
  onApproved: (sessionResult: string) => void;
  /**
   * Called when an attempt ends without a payment, since Drop-in reports these
   * only inside the form: `invalid` for fields it refused to submit, `ended`
   * for a refusal or error after which the session may no longer be payable.
   */
  onFailed: (reason: "invalid" | "ended") => void;
  /**
   * Called with true when Drop-in shows a step the shopper completes inside
   * the form, such as a 3D Secure challenge, and with false when the attempt
   * ends. The checkout is locked while a payment is processing, so it has to
   * let the shopper reach that step.
   */
  onShopperAction?: (shown: boolean) => void;
}

export function AdyenPaymentForm({
  sessionId,
  sessionData,
  clientKey,
  environment,
  amount,
  onReady,
  onBeforeSubmit,
  onApproved,
  onFailed,
  onShopperAction,
}: AdyenPaymentFormProps) {
  const t = useTranslations("checkout");
  const containerRef = useRef<HTMLDivElement>(null);
  const dropinRef = useRef<any>(null);
  const checkoutRef = useRef<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [shopperAction, setShopperAction] = useState(false);
  const initializedRef = useRef(false);
  const approvedRef = useRef(false);

  const onApprovedRef = useRef(onApproved);
  onApprovedRef.current = onApproved;
  const onBeforeSubmitRef = useRef(onBeforeSubmit);
  onBeforeSubmitRef.current = onBeforeSubmit;
  const onFailedRef = useRef(onFailed);
  onFailedRef.current = onFailed;
  const onShopperActionRef = useRef(onShopperAction);
  onShopperActionRef.current = onShopperAction;
  const didNotGoThroughRef = useRef("");
  didNotGoThroughRef.current = t("paymentDidNotGoThrough");
  const latestAmountRef = useRef(amount);
  latestAmountRef.current = amount;
  // What Drop-in shows; a session starts at the amount it was created for.
  const shownAmountRef = useRef(amount);

  const showShopperAction = useCallback((shown: boolean) => {
    setShopperAction(shown);
    onShopperActionRef.current?.(shown);
  }, []);

  const resolvedClientKey = clientKey || adyenClientKey;
  const resolvedEnvironment = resolveAdyenEnvironment(environment);

  // Adyen sessions flow handles payment internally — the Drop-in
  // calls onPaymentCompleted when done. confirmPayment just checks
  // if the payment was already approved.
  const confirmPayment = useCallback(
    async (_returnUrl: string): Promise<{ error?: string }> => {
      if (approvedRef.current) {
        return {};
      }
      if (!dropinRef.current) {
        return { error: "Adyen has not loaded yet" };
      }
      showShopperAction(false);
      // Invalid fields get Drop-in's own messages and no callback at all.
      if (dropinRef.current.activePaymentMethod && !dropinRef.current.isValid) {
        dropinRef.current.showValidation();
        onFailedRef.current("invalid");
        return {};
      }
      setError(null);
      try {
        dropinRef.current.submit();
      } catch (err) {
        return {
          error:
            err instanceof Error
              ? err.message
              : "An error occurred during payment.",
        };
      }
      // The Drop-in will handle the rest via onPaymentCompleted.
      return {};
    },
    [showShopperAction],
  );

  const fetchUpdates = useCallback(async () => {}, []);

  // A new amount before the session is payable: Spree took it already, and
  // Drop-in shows it in place, since reinitializing remounts the components
  // and wipes card details already typed. A change while Drop-in is still
  // loading is shown once it has loaded.
  const showLatestAmount = useCallback(() => {
    const checkout = checkoutRef.current;
    const next = latestAmountRef.current;
    if (!checkout || next?.value == null || !next.currency) return;
    const shown = shownAmountRef.current;
    if (shown?.value === next.value && shown?.currency === next.currency)
      return;
    shownAmountRef.current = { value: next.value, currency: next.currency };
    checkout.update?.(
      { amount: shownAmountRef.current },
      { shouldReinitializeCheckout: false },
    );
  }, []);

  const amountValue = amount?.value;
  const amountCurrency = amount?.currency;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the amount is what re-runs this; the callback reads it from a ref
  useEffect(() => {
    showLatestAmount();
  }, [amountValue, amountCurrency, showLatestAmount]);

  useEffect(() => {
    if (initializedRef.current) return;
    if (!containerRef.current) return;
    initializedRef.current = true;

    let cancelled = false;

    async function init() {
      try {
        const adyen = await import("@adyen/adyen-web");
        const { AdyenCheckout, Dropin } = adyen;
        const components = ADYEN_DROPIN_COMPONENTS.map(
          (name) => (adyen as Record<string, any>)[name],
        );
        if (cancelled || !containerRef.current) return;

        AdyenCheckout.register(...components);

        // Drop-in ends a refused, cancelled or failed attempt on its final
        // error screen, which takes no other attempt, so it is set back to
        // ready. Adyen gives no reason to the browser, so the message is one.
        const endWithoutPayment = () => {
          dropinRef.current?.setStatus?.("ready");
          setError(didNotGoThroughRef.current);
          onFailedRef.current("ended");
        };

        const checkout = await AdyenCheckout({
          clientKey: resolvedClientKey,
          environment: resolvedEnvironment,
          session: {
            id: sessionId,
            sessionData,
          },
          showPayButton: false,
          // The session opens unpayable; Spree makes it payable at the amount
          // it holds, and only then may Drop-in pay it.
          beforeSubmit: (data: any, _component: any, actions: any) => {
            onBeforeSubmitRef
              .current()
              .then((payableSessionData) => {
                actions.resolve({ ...data, sessionData: payableSessionData });
              })
              .catch((err: unknown) => {
                setError(
                  err instanceof Error
                    ? err.message
                    : "The payment could not be started. Please try again.",
                );
                actions.reject();
                onFailedRef.current("ended");
              });
          },
          onActionHandled: (handled: any) => {
            if (SHOPPER_ACTIONS.has(handled?.actionDescription)) {
              showShopperAction(true);
            }
          },
          onPaymentCompleted: (result: any) => {
            showShopperAction(false);
            if (
              result.resultCode === "Authorised" ||
              result.resultCode === "Pending" ||
              result.resultCode === "Received"
            ) {
              approvedRef.current = true;
              setError(null);
              // Pass sessionResult to the backend for verification
              const sr =
                "sessionResult" in result ? result.sessionResult : undefined;
              onApprovedRef.current(sr ?? "");
            } else {
              endWithoutPayment();
            }
          },
          onPaymentFailed: () => {
            showShopperAction(false);
            endWithoutPayment();
          },
          onError: (err: any) => {
            showShopperAction(false);
            const msg = err?.message || "An error occurred during payment.";
            setError(msg);
            onFailedRef.current("ended");
          },
        } as any);

        if (cancelled || !containerRef.current) return;
        checkoutRef.current = checkout;
        showLatestAmount();

        const dropin = new Dropin(checkout, {
          openFirstPaymentMethod: true,
          paymentMethodComponents: components,
          // The card fields sit in Adyen's iframes; the rest of the form is
          // themed by .adyen-theme in globals.css.
          paymentMethodsConfiguration: {
            card: { styles: ADYEN_CARD_FIELD_STYLES },
          },
        });

        // Mount into a non-React-managed DOM node to avoid Preact/React conflicts
        const mountNode = document.createElement("div");
        containerRef.current.appendChild(mountNode);
        dropin.mount(mountNode);
        dropinRef.current = dropin;
        onReady({ confirmPayment, fetchUpdates });
      } catch (err) {
        initializedRef.current = false;
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to initialize payment form.",
          );
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      try {
        dropinRef.current?.unmount();
      } catch {
        // unmount can throw if not mounted
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
      checkoutRef.current = null;
      initializedRef.current = false;
      showShopperAction(false);
    };
  }, [
    sessionId,
    sessionData,
    resolvedClientKey,
    resolvedEnvironment,
    onReady,
    confirmPayment,
    fetchUpdates,
    showLatestAmount,
    showShopperAction,
  ]);

  return (
    <div>
      <div
        ref={containerRef}
        className={cn(
          "adyen-theme",
          shopperAction && "pointer-events-auto select-auto",
        )}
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
