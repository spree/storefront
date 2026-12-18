"use client";

import type { Cart, CountryCode, Fulfillment } from "@spree/sdk";
import {
  Elements,
  ExpressCheckoutElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import type {
  StripeExpressCheckoutElementClickEvent,
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementReadyEvent,
  StripeExpressCheckoutElementShippingAddressChangeEvent,
  StripeExpressCheckoutElementShippingRateChangeEvent,
} from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  STRIPE_APPEARANCE,
  STRIPE_FONTS,
} from "@/components/checkout/stripe-appearance";
import { CircleAlert, Loader2 } from "@/components/ui/icons";
import {
  expressCheckoutCreateSession,
  expressCheckoutFinalize,
  expressCheckoutPreparePayment,
  expressCheckoutResolveShipping,
  expressCheckoutSelectRates,
} from "@/lib/data/express-checkout-flow";
import { awaitsShopperFields } from "@/lib/utils/custom-fields";
import {
  buildLineItems,
  buildSheetLineItems,
  buildShippingRateMap,
  buildSpreeAddress,
  deliveryRateSelections,
  hasPayableTotal,
  holdsDeliveryMethod,
  parseName,
  sheetAmount,
} from "@/lib/utils/express-checkout";
import {
  findStripeMethod,
  getStripe,
  stripePublishableKey,
} from "@/lib/utils/stripe";

export interface ExpressCheckoutButtonProps {
  cart: Cart;
  basePath: string;
  onComplete: () => void | Promise<void>;
  onProcessingChange?: (processing: boolean) => void;
  onAvailabilityChange?: (available: boolean) => void;
  maxColumns?: number;
  showDivider?: boolean;
}

interface ExpressCheckoutInnerProps extends ExpressCheckoutButtonProps {
  /** The key of the Stripe account that loaded these Elements. */
  publishableKey: string;
}

function ExpressCheckoutInner({
  cart,
  publishableKey,
  basePath,
  onComplete,
  onProcessingChange,
  onAvailabilityChange,
  maxColumns = 1,
  showDivider = true,
}: ExpressCheckoutInnerProps) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const t = useTranslations("expressCheckout");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const isConfirmingRef = useRef(false);
  const isGooglePayRef = useRef(false);
  const methodIdsRef = useRef(new Map<string, string>());
  const fulfillmentsRef = useRef<Fulfillment[]>([]);
  // The total last put in the sheet, which Pay must not exceed or undercut.
  const sheetAmountRef = useRef<number | null>(null);
  const onProcessingChangeRef = useRef(onProcessingChange);
  onProcessingChangeRef.current = onProcessingChange;
  const onAvailabilityChangeRef = useRef(onAvailabilityChange);
  onAvailabilityChangeRef.current = onAvailabilityChange;

  const updateProcessing = useCallback((value: boolean) => {
    setProcessing(value);
    onProcessingChangeRef.current?.(value);
  }, []);

  // Sync amount with Elements when cart changes (without remounting).
  // Must use buildLineItems total (not just item_total) because the cart
  // may already include tax/discounts from a prior checkout attempt.
  const cartLineItemsAmount = useMemo(() => {
    const items = buildLineItems(cart);
    return items.reduce((sum, item) => sum + item.amount, 0);
  }, [cart]);

  useEffect(() => {
    if (!elements) return;
    try {
      elements.update({ amount: cartLineItemsAmount });
    } catch (_) {
      /* non-fatal */
    }
  }, [elements, cartLineItemsAmount]);

  const handleReady = useCallback(
    (event: StripeExpressCheckoutElementReadyEvent) => {
      const methods = event.availablePaymentMethods;
      console.log("[ExpressCheckout] availablePaymentMethods:", methods);
      const isAvailable =
        methods !== undefined &&
        (methods.applePay || methods.googlePay || methods.link);
      setAvailable(isAvailable);
      onAvailabilityChangeRef.current?.(isAvailable);
    },
    [],
  );

  const handleClick = useCallback(
    (event: StripeExpressCheckoutElementClickEvent) => {
      isGooglePayRef.current = event.expressPaymentType === "google_pay";
      event.resolve({
        lineItems: buildLineItems(cart),
      });
    },
    [cart],
  );

  const handleShippingAddressChange = useCallback(
    async (event: StripeExpressCheckoutElementShippingAddressChangeEvent) => {
      try {
        const { address } = event;
        const result = await expressCheckoutResolveShipping(cart.id, {
          city: address.city,
          postal_code: address.postal_code,
          // A wallet sends any country; the API refuses one the store does not serve.
          country_code: address.country as CountryCode,
          state_name: address.state || undefined,
        });

        if (!result.success) {
          event.reject();
          return;
        }

        let order = result.cart;

        const { shippingRates, methodIds } = buildShippingRateMap(
          order.fulfillments || [],
          isGooglePayRef.current,
          order.currency,
        );
        methodIdsRef.current = methodIds;

        if (shippingRates.length === 0) {
          event.reject();
          return;
        }

        // The sheet preselects its first rate, so the cart must hold it too.
        const shownMethodId = methodIds.get(shippingRates[0].id)!;
        if (!holdsDeliveryMethod(order.fulfillments || [], shownMethodId)) {
          const selected = await expressCheckoutSelectRates(
            cart.id,
            deliveryRateSelections(order.fulfillments || [], shownMethodId),
          );
          if (!selected.success) {
            event.reject();
            return;
          }
          order = selected.cart;
        }
        fulfillmentsRef.current = order.fulfillments || [];

        const lineItems = buildSheetLineItems(order, t("shipping"));
        const amount = sheetAmount(order);

        // Amount must be updated BEFORE resolve — Stripe validates
        // that Elements amount >= sum(lineItems).
        if (!elements) throw new Error("Elements not available");
        elements.update({ amount });
        sheetAmountRef.current = amount;

        event.resolve({ shippingRates, lineItems });
      } catch (err) {
        console.error("[ExpressCheckout] shipping address error:", err);
        try {
          event.reject();
        } catch (_) {
          /* already resolved/rejected */
        }
      }
    },
    [cart.id, elements, t],
  );

  const handleShippingRateChange = useCallback(
    async (event: StripeExpressCheckoutElementShippingRateChangeEvent) => {
      try {
        const { shippingRate } = event;

        const methodId = methodIdsRef.current.get(shippingRate.id);
        const selections = methodId
          ? deliveryRateSelections(fulfillmentsRef.current, methodId)
          : [];
        if (selections.length === 0) {
          event.reject();
          return;
        }

        const result = await expressCheckoutSelectRates(cart.id, selections);
        if (!result.success) {
          event.reject();
          return;
        }
        fulfillmentsRef.current = result.cart.fulfillments || [];

        const lineItems = buildSheetLineItems(result.cart, t("shipping"));
        const newAmount = sheetAmount(result.cart);

        if (!elements) throw new Error("Elements not available");
        elements.update({ amount: newAmount });
        sheetAmountRef.current = newAmount;

        event.resolve({ lineItems });
      } catch (_err) {
        try {
          event.reject();
        } catch (_) {
          /* already resolved/rejected */
        }
      }
    },
    [cart.id, elements, t],
  );

  const handleConfirm = useCallback(
    async (event: StripeExpressCheckoutElementConfirmEvent) => {
      if (isConfirmingRef.current) return;

      if (!stripe || !elements) {
        event.paymentFailed({ reason: "fail" });
        return;
      }

      isConfirmingRef.current = true;
      const orderId = cart.id;
      setError(null);
      updateProcessing(true);

      let stripePaymentConfirmed = false;

      const fail = (
        reason:
          | "fail"
          | "invalid_shipping_address"
          | "invalid_billing_address"
          | "invalid_payment_data"
          | "address_unserviceable",
        msg: string,
        showInSheet = false,
      ) => {
        if (!stripePaymentConfirmed) {
          // The wallet sheet covers the page, so a message meant for the
          // buyer has to be shown in the sheet too.
          event.paymentFailed(
            showInSheet ? { reason, message: msg } : { reason },
          );
        }
        setError(msg);
        updateProcessing(false);
        isConfirmingRef.current = false;
      };

      try {
        const billing = event.billingDetails;
        const shipping = event.shippingAddress;
        const email = billing?.email || "";
        const phone = billing?.phone || "";

        const shippingName = parseName(shipping?.name || billing?.name || "");
        const billingName = parseName(billing?.name || shipping?.name || "");

        const shipAddr = shipping?.address || billing?.address;
        const billAddr = billing?.address || shipping?.address;

        if (!shipAddr || !billAddr) {
          fail("invalid_shipping_address", "Missing address");
          return;
        }

        const prepareResult = await expressCheckoutPreparePayment(orderId, {
          email,
          shipAddress: buildSpreeAddress(shippingName, shipAddr, phone),
          billAddress: buildSpreeAddress(billingName, billAddr, phone),
        });

        if (!prepareResult.success) {
          fail("invalid_shipping_address", prepareResult.error);
          return;
        }

        // Saving the full address re-quotes delivery from the store's default,
        // so the method chosen in the sheet is selected again, and nothing is
        // charged unless the cart then comes to the total the sheet showed.
        const methodId = event.shippingRate
          ? methodIdsRef.current.get(event.shippingRate.id)
          : undefined;
        const selections = methodId
          ? deliveryRateSelections(
              prepareResult.cart.fulfillments || [],
              methodId,
            )
          : [];
        if (selections.length === 0) {
          fail("fail", t("totalChanged"), true);
          return;
        }
        const selectResult = await expressCheckoutSelectRates(
          orderId,
          selections,
        );
        if (!selectResult.success) {
          fail("fail", selectResult.error);
          return;
        }
        if (sheetAmount(selectResult.cart) !== sheetAmountRef.current) {
          fail("fail", t("totalChanged"), true);
          return;
        }
        const advancedOrder = selectResult.cart;

        const submitResult = await elements.submit();
        if (submitResult.error) {
          fail(
            "fail",
            submitResult.error.message || "Payment submission failed",
          );
          return;
        }

        const { error: pmError, paymentMethod } =
          await stripe.createPaymentMethod({ elements });
        if (pmError || !paymentMethod) {
          fail(
            "invalid_payment_data",
            pmError?.message || "Failed to create payment method",
          );
          return;
        }

        const orderPaymentMethods =
          advancedOrder?.payment_methods ?? cart.payment_methods;
        // The address can change the methods the cart is offered. A session
        // on another Stripe account could not be confirmed with these
        // Elements, so pay only through the account that loaded them.
        const sessionPaymentMethod = findStripeMethod(
          orderPaymentMethods,
          publishableKey,
        );
        if (!sessionPaymentMethod) {
          fail("fail", "No payment method available");
          return;
        }

        const sessionResult = await expressCheckoutCreateSession(
          orderId,
          sessionPaymentMethod.id,
          paymentMethod.id,
        );

        if (!sessionResult.success || !sessionResult.session) {
          fail(
            "fail",
            !sessionResult.success
              ? sessionResult.error
              : "Failed to create payment session",
          );
          return;
        }

        const clientSecret = sessionResult.session.external_data
          ?.client_secret as string | undefined;
        const sessionId = sessionResult.session.id;

        if (!clientSecret) {
          fail("fail", "Failed to initialize payment");
          return;
        }

        const returnUrl = `${window.location.origin}${basePath}/confirm-payment/${orderId}?session=${sessionId}`;
        const { error: confirmError } = await stripe.confirmPayment({
          clientSecret,
          confirmParams: {
            payment_method: paymentMethod.id,
            return_url: returnUrl,
          },
          redirect: "if_required",
        });

        if (confirmError) {
          fail("fail", confirmError.message || "Payment confirmation failed");
          return;
        }
        stripePaymentConfirmed = true;

        try {
          const finalizeResult = await expressCheckoutFinalize(
            orderId,
            sessionId,
          );
          if (!finalizeResult.success) {
            console.warn(
              "Express checkout finalization failed (payment confirmed, backend will reconcile):",
              finalizeResult.error,
            );
          } else if (finalizeResult.order) {
            const { cacheCompletedOrder } = await import(
              "@/lib/utils/completed-order-cache"
            );
            cacheCompletedOrder(orderId, finalizeResult.order);
          }
        } catch (_completeErr) {
          /* non-blocking — backend will reconcile */
        }

        router.push(`${basePath}/order-placed/${orderId}`);
        try {
          await onComplete();
        } catch (_onCompleteErr) {
          /* onComplete failed — non-blocking, navigation already fired */
        } finally {
          isConfirmingRef.current = false;
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "An unexpected error occurred";
        fail("fail", msg);
      }
    },
    [
      stripe,
      elements,
      cart.id,
      cart.payment_methods,
      basePath,
      onComplete,
      router,
      updateProcessing,
      t,
      publishableKey,
    ],
  );

  const handleCancel = useCallback(() => {
    // No-op: placeholder address on cart doesn't persist to address book
    // and will be overwritten by next checkout attempt.
  }, []);

  if (available === false) return null;

  return (
    <div className="w-full">
      {/* Shared container — smoothly transitions between buttons and finalizing state */}
      <div className="relative overflow-hidden">
        {/* Finalizing overlay — fades in on top of the button area */}
        <div
          className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/90 transition-opacity duration-500 ease-out motion-reduce:transition-none ${
            processing ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <Loader2
            aria-hidden="true"
            className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none"
          />
          <p className="mt-3 text-sm font-light text-muted-foreground">
            {t("finalizingPayment")}
          </p>
        </div>

        {/* Buttons area — min-h keeps space, content fades out when processing */}
        <div className="relative min-h-12">
          {/* Spinner — overlays the button area, fades out when ready */}
          <div
            className={`absolute inset-0 flex items-center justify-center border border-border bg-background transition-opacity duration-300 motion-reduce:transition-none ${
              available === null && !processing
                ? "opacity-100"
                : "opacity-0 pointer-events-none"
            }`}
          >
            <Loader2
              aria-hidden="true"
              className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none"
            />
          </div>

          {/* Buttons — always mounted so Stripe can init, fade in when ready */}
          <div
            className={`transition-opacity duration-300 ease-out motion-reduce:transition-none ${
              available === true && !processing ? "opacity-100" : "opacity-0"
            }`}
          >
            <ExpressCheckoutElement
              options={{
                paymentMethods: {
                  applePay: "auto",
                  googlePay: "auto",
                  link: "auto",
                },
                buttonType: {
                  applePay: "check-out",
                  googlePay: "checkout",
                },
                buttonTheme: {
                  applePay: "black",
                  googlePay: "black",
                },
                layout: {
                  maxColumns,
                  maxRows: 2,
                },
                // h-12, like the storefront's buttons.
                buttonHeight: 48,
                emailRequired: true,
                phoneNumberRequired: true,
                shippingAddressRequired: true,
              }}
              onReady={handleReady}
              onClick={handleClick}
              onConfirm={handleConfirm}
              onCancel={handleCancel}
              onShippingAddressChange={handleShippingAddressChange}
              onShippingRateChange={handleShippingRateChange}
            />
            {error && (
              <div className="mt-3 border border-destructive bg-muted px-4 py-3">
                <p className="flex items-center gap-2 text-sm font-light text-destructive">
                  <CircleAlert
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  />
                  {error}
                </p>
              </div>
            )}
            {available && showDivider && (
              <div className="mt-3 flex items-center gap-3">
                <span className="h-px flex-1 bg-border" />
                <span className="text-[0.8125rem] leading-none text-muted-foreground uppercase">
                  {t("or")}
                </span>
                <span className="h-px flex-1 bg-border" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ExpressCheckoutWithElements({
  cart,
  publishableKey,
  basePath,
  onComplete,
  onProcessingChange,
  onAvailabilityChange,
  maxColumns,
  showDivider,
}: ExpressCheckoutInnerProps) {
  const currency = cart.currency.toLowerCase();

  // Use refs for amount/currency so Elements options stays stable
  // and doesn't cause remount (which destroys the ExpressCheckoutElement).
  // Amount updates are handled via elements.update() inside the inner component.
  // Must use buildLineItems total (not just item_total) because the cart
  // may already include tax/discounts from a prior checkout attempt.
  const initialAmountRef = useRef(() => {
    const items = buildLineItems(cart);
    return items.reduce((sum, item) => sum + item.amount, 0);
  });
  const initialCurrencyRef = useRef(currency);

  const options = useMemo(
    () => ({
      mode: "payment" as const,
      amount: initialAmountRef.current(),
      currency: initialCurrencyRef.current,
      paymentMethodCreation: "manual" as const,
      appearance: STRIPE_APPEARANCE,
      fonts: STRIPE_FONTS,
    }),
    [],
  );

  return (
    <Elements stripe={getStripe(publishableKey)} options={options}>
      <ExpressCheckoutInner
        cart={cart}
        publishableKey={publishableKey}
        basePath={basePath}
        onComplete={onComplete}
        onProcessingChange={onProcessingChange}
        onAvailabilityChange={onAvailabilityChange}
        maxColumns={maxColumns}
        showDivider={showDivider}
      />
    </Elements>
  );
}

export function ExpressCheckoutButton(props: ExpressCheckoutButtonProps) {
  const { onAvailabilityChange, cart } = props;

  // Express Checkout needs a positive payable amount. A prices-hidden cart has
  // a null total, which would otherwise mount Elements with `amount: 0` and
  // break the flow — so skip it entirely and report unavailable.
  const payable = hasPayableTotal(cart);
  // A Stripe method Spree sends without a publishable key is misconfigured;
  // Stripe.js cannot load for it, so Express Checkout uses the first Stripe
  // method that has one, and is unavailable when none does.
  const publishableKey = stripePublishableKey(
    findStripeMethod(cart.payment_methods),
  );
  // A wallet charges from its own sheet, which cannot ask for the order fields
  // the merchant requires, so it waits until the cart has them — otherwise the
  // payment is taken and completion then refuses the order.
  const available = Boolean(
    publishableKey && payable && !awaitsShopperFields(cart),
  );

  useEffect(() => {
    if (!available) {
      onAvailabilityChange?.(false);
    }
  }, [onAvailabilityChange, available]);

  if (!publishableKey || !available) {
    return null;
  }

  // Elements keeps the first Stripe instance it is given, so a different
  // account needs a fresh subtree; amount changes keep the mounted one.
  return (
    <ExpressCheckoutWithElements
      key={publishableKey}
      {...props}
      publishableKey={publishableKey}
    />
  );
}
