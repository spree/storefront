"use client";

import type {
  Address,
  AddressUpdateParams,
  Cart,
  CartAddressParams,
  Country,
  CountryCode,
} from "@spree/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AddressSection,
  type AddressSectionHandle,
} from "@/components/checkout/AddressSection";
import { DeliveryMethodSection } from "@/components/checkout/DeliveryMethodSection";
import { ExpressCheckoutPlaceholder } from "@/components/checkout/ExpressCheckoutPlaceholder";
import {
  type OrderFieldsSaveResult,
  OrderFieldsSection,
  type OrderFieldsSectionHandle,
  OrderFieldsUnavailable,
} from "@/components/checkout/OrderFieldsSection";
import {
  billingFollowsShipping,
  type PaymentCompleteResult,
  PaymentSection,
  type PaymentSectionHandle,
} from "@/components/checkout/PaymentSection";
import {
  PurchaseOrderSection,
  type PurchaseOrderSectionHandle,
} from "@/components/checkout/PurchaseOrderSection";
import { PolicyConsent } from "@/components/policy/PolicyConsent";
import { Button } from "@/components/ui/button";
import { CircleAlert, Loader2 } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useCheckout } from "@/contexts/CheckoutContext";
import {
  trackAddPaymentInfo,
  trackAddShippingInfo,
  trackBeginCheckout,
} from "@/lib/analytics/gtm";
import {
  identifyKlaviyo,
  trackKlaviyoStartedCheckout,
} from "@/lib/analytics/klaviyo";
import type { RouteCountry } from "@/lib/codes";
import { updateAddress } from "@/lib/data/addresses";
import {
  applyCode,
  getCheckoutOrder,
  getCheckoutOrderFields,
  removeDiscountCode,
  removeGiftCard,
  selectDeliveryRate,
  updateCartCustomFields,
  updateCartPoNumber,
  updateOrderAddresses,
} from "@/lib/data/checkout";
import {
  adoptSoleStandingCompany,
  getCartAddresses,
} from "@/lib/data/companies";
import { isAuthenticated as checkAuth } from "@/lib/data/cookies";
import { getCountry } from "@/lib/data/countries";
import { getMarketCountries, resolveMarket } from "@/lib/data/markets";
import {
  completeCheckoutOrder,
  completeCheckoutPaymentSession,
} from "@/lib/data/payment";
import { cn } from "@/lib/utils";
import {
  CUSTOM_FIELD_REQUIRED,
  isPaymentRequirement,
} from "@/lib/utils/custom-fields";
import { canOfferExpressCheckout } from "@/lib/utils/express-checkout";
import { isDigitalOnly } from "@/lib/utils/fulfillment";
import { extractBasePath } from "@/lib/utils/path";
import type {
  CheckoutOrderFields,
  CustomFieldEntry,
} from "@/types/custom-fields";
import { CheckoutSidebar } from "./CheckoutSidebar";
import type { CheckoutInitialData } from "./page";

const ExpressCheckoutButton = dynamic(
  () =>
    import("@/components/checkout/ExpressCheckoutButton").then((m) => ({
      default: m.ExpressCheckoutButton,
    })),
  { ssr: false, loading: () => <ExpressCheckoutPlaceholder /> },
);

const NO_ORDER_FIELDS: CheckoutOrderFields = {
  definitions: [],
  values: {},
  failed: false,
};

// Fingerprint of line-item state only. Used to detect when CartContext
// has a different set of line items than our local checkout cart —
// happens when Next's router cache restores a prior /checkout/[id] view
// after the user went back, added/removed/changed quantities, and
// returned.
//
// Intentionally excludes discount/total/tax/delivery fields: those
// change as a result of checkout-page mutations (apply discount, select
// shipping, etc.) that update local `cart` but not `contextCart`, and
// we don't want those legitimate divergences to trigger an overwrite.
// Line items don't change from checkout-page mutations.
function cartItemsFingerprint(cart: Cart | null): string {
  if (!cart) return "";
  return (cart.items ?? []).map((i) => `${i.id}:${i.quantity}`).join(",");
}

// The delivery the buyer is looking at: each shipment's selected option, as
// named and priced on screen. Ids are left out because a rebuild that keeps
// the choice (after a corrected phone number) issues new ones.
function deliveryFingerprint(cart: Cart | null): string {
  if (!cart) return "";
  return (cart.fulfillments ?? [])
    .map((f) => {
      const rate = f.delivery_rates.find((r) => r.selected);
      return `${rate?.name ?? ""}:${rate?.display_cost ?? ""}`;
    })
    .join(",");
}

interface CheckoutPageContentProps {
  cartId: string;
  urlCountry: RouteCountry;
  initialData: CheckoutInitialData | null;
}

function CheckoutPageContentInner({
  cartId,
  urlCountry,
  initialData,
}: CheckoutPageContentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const { setSummaryContent, setSummaryTotal } = useCheckout();
  const { cart: contextCart } = useCart();
  const t = useTranslations("checkout");
  const tc = useTranslations("common");
  const { user, loading: authLoading } = useAuth();

  // Pick up payment errors from the confirm-payment redirect
  const paymentError = searchParams.get("payment_error");

  // Initialize state from server-fetched data — no loading skeleton needed
  const [cart, setCart] = useState<Cart | null>(initialData?.cart ?? null);
  const [countries, setCountries] = useState<Country[]>(
    initialData?.countries ?? [],
  );
  // Everything the cart accepts, each entry naming the book it came out of.
  const [selectableAddresses, setSelectableAddresses] = useState<Address[]>(
    initialData?.selectableAddresses ?? [],
  );
  const [isAuthenticated, setIsAuthenticated] = useState(
    initialData?.isAuthenticated ?? false,
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(paymentError);
  const [processing, setProcessing] = useState(false);
  // A step the payment form shows for the shopper, such as a 3D Secure
  // challenge, while the payment is processing.
  const [shopperAction, setShopperAction] = useState(false);
  // Unknown until Stripe reports the browser's wallets; its place is held
  // meanwhile.
  const [expressAvailable, setExpressAvailable] = useState<boolean | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string[]>>(
    {},
  );
  const [orderFields, setOrderFields] = useState<CheckoutOrderFields>(
    initialData?.orderFields ?? NO_ORDER_FIELDS,
  );
  // Unmet required order fields by `full_key`, from the last Pay Now.
  const [orderFieldErrors, setOrderFieldErrors] = useState<
    Record<string, string[]>
  >({});
  const [policyConsent, setPolicyConsent] = useState(false);
  const [policyError, setPolicyError] = useState(false);
  const [isSessionPayment, setIsSessionPayment] = useState(true);
  const [errorSection, setErrorSection] = useState<string | null>(null);

  const fulfillments = cart?.fulfillments ?? [];
  // Digital deliveries need no address and no choice of method, so their
  // sections are left out and billing is entered on its own.
  const digitalOnly = isDigitalOnly(fulfillments);

  // Runs after the render that shows the section's errors, so delivery
  // options that the same update brought in already exist to be focused.
  useEffect(() => {
    if (!errorSection) return;
    const el = document.getElementById(`checkout-section-${errorSection}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    el?.querySelector<HTMLElement>(
      '[role="radio"][aria-checked="true"]',
    )?.focus({ preventScroll: true });
    setErrorSection(null);
  }, [errorSection]);

  const cartRef = useRef(cart);
  cartRef.current = cart;
  const routerRef = useRef(router);
  routerRef.current = router;
  const tRef = useRef(t);
  tRef.current = t;
  const beginCheckoutFiredRef = useRef(false);
  // Klaviyo needs to know the shopper, so Started Checkout waits for an email:
  // the cart's own when checkout opens, otherwise the first one saved here,
  // whether alone or together with the address.
  const klaviyoCheckoutStartedRef = useRef(false);
  const klaviyoEmailRef = useRef<string | null>(null);
  const startKlaviyoCheckout = useCallback(
    (checkoutCart: Cart | null | undefined) => {
      const email = checkoutCart?.email;
      if (!email) return;
      if (email !== klaviyoEmailRef.current) {
        klaviyoEmailRef.current = email;
        identifyKlaviyo(email);
      }
      if (klaviyoCheckoutStartedRef.current) return;
      klaviyoCheckoutStartedRef.current = true;
      trackKlaviyoStartedCheckout(checkoutCart, basePath);
    },
    [basePath],
  );
  const paymentRef = useRef<PaymentSectionHandle>(null);
  const purchaseOrderRef = useRef<PurchaseOrderSectionHandle>(null);
  const orderFieldsRef = useRef<OrderFieldsSectionHandle>(null);
  // "Same as shipping address", as the payment section last reported it; null
  // until it mounts, when the cart's own addresses decide.
  const billingFollowsShippingRef = useRef<boolean | null>(null);
  const handleUseShippingForBillingChange = useCallback((checked: boolean) => {
    billingFollowsShippingRef.current = checked;
  }, []);

  const errorBannerRef = useRef<HTMLDivElement>(null);
  const policyErrorRef = useRef(policyError);
  policyErrorRef.current = policyError;
  // The banner sits above the form, out of sight of Place Order; the consent
  // checkbox scrolls to its own error instead.
  useEffect(() => {
    if (!error || policyErrorRef.current) return;
    errorBannerRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [error]);
  // What was on screen when Place Order was pressed. Taken on pointerdown,
  // which fires before the address block's blur save can re-render the cart.
  const shownCartRef = useRef<Cart | null>(null);
  const addressRef = useRef<AddressSectionHandle>(null);
  // Set while Place Order runs, so a second press during its waits does not
  // start a second payment.
  const placingOrderRef = useRef(false);

  // Handle code application (discount code or gift card — single input field)
  const handleApplyCode = useCallback(async (code: string) => {
    const currentOrder = cartRef.current;
    if (!currentOrder)
      return { success: false, error: tRef.current("noOrder") };

    const result = await applyCode(currentOrder.id, code);
    if (result.success && result.cart) {
      setCart(result.cart);
    }
    return result;
  }, []);

  const handleRemoveDiscount = useCallback(async (discountCode: string) => {
    const currentOrder = cartRef.current;
    if (!currentOrder)
      return { success: false, error: tRef.current("noOrder") };

    const result = await removeDiscountCode(currentOrder.id, discountCode);
    if (result.success && result.cart) {
      setCart(result.cart);
    }
    return result;
  }, []);

  const handleRemoveGiftCard = useCallback(async (giftCardId: string) => {
    const currentOrder = cartRef.current;
    if (!currentOrder)
      return { success: false, error: tRef.current("noOrder") };

    const result = await removeGiftCard(currentOrder.id, giftCardId);
    if (result.success && result.cart) {
      setCart(result.cart);
    }
    return result;
  }, []);

  // useLayoutEffect so the sidebar renders on the first paint (before the
  // browser paints the empty slot). Always re-publish when `cart` changes.
  useLayoutEffect(() => {
    if (cart) {
      setSummaryContent(
        <CheckoutSidebar
          cart={cart}
          onApplyCode={handleApplyCode}
          onRemoveDiscount={handleRemoveDiscount}
          onRemoveGiftCard={handleRemoveGiftCard}
        />,
      );
      setSummaryTotal(cart.display_total);
    } else {
      setSummaryContent(null);
      setSummaryTotal(null);
    }
  }, [
    cart,
    setSummaryContent,
    setSummaryTotal,
    handleApplyCode,
    handleRemoveDiscount,
    handleRemoveGiftCard,
  ]);

  // Refresh cart data (used after coupon changes, express checkout, etc.)
  const loadOrder = useCallback(async () => {
    setLoading(true);
    if (!paymentError) setError(null);

    try {
      const [loadedCart, market, authStatus] = await Promise.all([
        getCheckoutOrder(cartId),
        resolveMarket(urlCountry).catch(() => null),
        checkAuth(),
      ]);

      // A buyer with one membership never picked a company, so checkout names
      // it for them — before the addresses are read, since that is what puts
      // their employer's sites on offer. Does nothing once the cart names one.
      const cartData =
        authStatus && loadedCart && loadedCart.current_step !== "complete"
          ? ((await adoptSoleStandingCompany(loadedCart)) ?? loadedCart)
          : loadedCart;

      // The list follows the cart: a company named since the last load changes
      // which addresses may be offered. Guests keep no book and the call needs
      // a customer JWT, so skip it rather than spend a failing round-trip on
      // every refresh.
      const addresses =
        authStatus && cartData ? await getCartAddresses(cartData.id) : [];

      const countriesData = market
        ? await getMarketCountries(market.id).catch(() => ({
            data: [] as Country[],
          }))
        : { data: [] as Country[] };

      if (!cartData) {
        setError(tRef.current("orderNotFound"));
        setLoading(false);
        return;
      }

      if (cartData.current_step === "complete") {
        routerRef.current.push(`${basePath}/order-placed/${cartId}`);
        return;
      }

      // Read after the cart, which it reads again for the saved values.
      const fields = await getCheckoutOrderFields(cartData.id);

      setCart(cartData);
      setOrderFields(fields);
      setCountries(countriesData.data);
      setSelectableAddresses(addresses);
      setIsAuthenticated(authStatus);

      return cartData;
    } catch {
      setError(tRef.current("failedToLoadCheckout"));
      return null;
    } finally {
      setLoading(false);
    }
  }, [cartId, urlCountry, basePath, paymentError]);

  // Only fetch on mount if we don't have initial data (e.g. client-side navigation)
  useEffect(() => {
    if (initialData) {
      // Fire begin_checkout analytics for SSR-loaded data
      if (!beginCheckoutFiredRef.current && initialData.cart) {
        try {
          trackBeginCheckout(initialData.cart);
        } catch {
          // Analytics should never break checkout flow
        }
        startKlaviyoCheckout(initialData.cart);
        beginCheckoutFiredRef.current = true;
      }
      return;
    }
    loadOrder().then((cartData) => {
      if (cartData && !beginCheckoutFiredRef.current) {
        try {
          trackBeginCheckout(cartData);
        } catch {
          // Analytics should never break checkout flow
        }
        startKlaviyoCheckout(cartData);
        beginCheckoutFiredRef.current = true;
      }
    });
  }, [initialData, loadOrder, startKlaviyoCheckout]);

  // When the router cache restores a stale /checkout/[id] view (e.g. the
  // user added an item, went to checkout, went back, changed quantity,
  // and returned), our local `cart` keeps the old line items. CartContext
  // refreshes on every pathname change, so when its line-item fingerprint
  // disagrees with ours, refetch the checkout cart so we get the new
  // items plus recalculated totals — `contextCart` itself doesn't carry
  // the checkout-side discount/shipping calculations, so we use it only
  // as a staleness signal, not as the source of truth.
  //
  // We compare line items only, not totals — checkout-page mutations
  // (apply discount, select shipping, etc.) change totals locally but
  // don't reach CartContext, so we'd ping-pong if we keyed on those.
  // Line items only change via cart-page mutations, which CartContext
  // does see.
  //
  // Only `cart` is touched — addresses / countries / auth state are left
  // alone, so the address form keeps typed input.
  //
  // Synced once per context fingerprint: a refresh after a failed payment can
  // show line items another tab changed before CartContext sees them, and
  // refetching on every resulting `cart` change would never stop.
  const syncedContextFingerprintRef = useRef<string | null>(null);
  useEffect(() => {
    if (!contextCart || contextCart.id !== cartId) return;
    const contextFingerprint = cartItemsFingerprint(contextCart);
    if (contextFingerprint === cartItemsFingerprint(cart)) return;
    if (syncedContextFingerprintRef.current === contextFingerprint) return;
    let cancelled = false;
    getCheckoutOrder(cartId)
      .then((fresh) => {
        if (cancelled || !fresh) return;
        syncedContextFingerprintRef.current = contextFingerprint;
        if (fresh.current_step === "complete") {
          routerRef.current.push(`${basePath}/order-placed/${cartId}`);
          return;
        }
        setCart(fresh);
      })
      .catch(() => {
        // Best-effort refresh — keep the current cart on failure rather
        // than wiping checkout state.
      });
    return () => {
      cancelled = true;
    };
  }, [contextCart, cartId, cart, basePath]);

  // Handle email blur — persist email as the first backend call
  const handleEmailBlur = useCallback(
    async (email: string) => {
      const currentOrder = cartRef.current;
      if (!currentOrder || !email.trim()) return;

      // Only persist email if it changed
      if (email === currentOrder.email) return;

      try {
        const result = await updateOrderAddresses(currentOrder.id, { email });
        if (result.success && result.cart) {
          setCart(result.cart);
          startKlaviyoCheckout(result.cart);
        }
      } catch {
        // Email save failure is not critical — will be caught on "Pay now"
      }
    },
    [startKlaviyoCheckout],
  );

  // Handle auto-save (address + email on blur). Resolves with the error when
  // the cart refused the address, which then still holds the one before it.
  const handleAutoSave = useCallback(
    async (addressData: {
      email: string;
      shipping_address?: CartAddressParams;
      shipping_address_id?: string;
    }): Promise<{ error?: string }> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return {};

      setSaving(true);
      setError(null);

      // Billing moves with shipping while "Same as shipping address" is
      // ticked; left behind, it would be taxed on an address the customer
      // no longer uses, and refuse every pick until Pay.
      const followShipping =
        billingFollowsShippingRef.current ??
        billingFollowsShipping(currentOrder);

      try {
        const updateResult = await updateOrderAddresses(currentOrder.id, {
          email: addressData.email,
          ...(addressData.shipping_address && {
            shipping_address: addressData.shipping_address,
          }),
          ...(addressData.shipping_address_id && {
            shipping_address_id: addressData.shipping_address_id,
          }),
          ...(followShipping && { use_shipping: true }),
        });

        if (!updateResult.success) {
          const message =
            updateResult.error || tRef.current("failedToSaveAddress");
          setError(message);
          return { error: message };
        }

        if (updateResult.cart) {
          setCart(updateResult.cart);
          startKlaviyoCheckout(updateResult.cart);
        }
        return {};
      } catch {
        const message = tRef.current("generalError");
        setError(message);
        return { error: message };
      } finally {
        setSaving(false);
      }
    },
    [startKlaviyoCheckout],
  );

  // Handle the purchase-order reference. Written on blur, and once more at
  // Place Order only if the field still holds something the cart does not.
  const handleSavePoNumber = useCallback(
    async (poNumber: string): Promise<boolean> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return false;

      setError(null);

      try {
        const result = await updateCartPoNumber(currentOrder.id, poNumber);
        if (!result.success) {
          setError(result.error || tRef.current("failedToSavePoNumber"));
          return false;
        }
        if (result.cart) setCart(result.cart);
        return true;
      } catch {
        setError(tRef.current("failedToSavePoNumber"));
        return false;
      }
    },
    [],
  );

  // Read the order fields again after they failed to load. Returns what was
  // read, for Pay Now to check requirements against.
  const reloadOrderFields = useCallback(async (): Promise<
    CheckoutOrderFields | undefined
  > => {
    const currentOrder = cartRef.current;
    if (!currentOrder) return undefined;
    const fields = await getCheckoutOrderFields(currentOrder.id);
    setOrderFields(fields);
    return fields;
  }, []);

  const retryOrderFields = useCallback(async (): Promise<void> => {
    await reloadOrderFields();
  }, [reloadOrderFields]);

  // Handle the shopper-filled order fields. Written on blur (or at once for a
  // checkbox or a choice), and once more at Pay Now for anything still unsaved.
  const handleSaveOrderFields = useCallback(
    async (entries: CustomFieldEntry[]): Promise<OrderFieldsSaveResult> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return { success: false, fieldErrors: {} };

      setError(null);

      try {
        const result = await updateCartCustomFields(currentOrder.id, entries);
        if (!result.success) {
          // The store dropped a field since checkout read them, and every
          // write naming it is refused: read the fields again, so it stops
          // being sent and the rest can be saved.
          if (result.fieldsChanged) void reloadOrderFields();
          // A refusal naming fields is shown next to them; anything else has
          // nowhere better to go than the banner.
          if (Object.keys(result.fieldErrors).length === 0) {
            setError(result.error || tRef.current("failedToSaveOrderDetails"));
          }
          return { success: false, fieldErrors: result.fieldErrors };
        }
        setCart(result.cart);
        return { success: true };
      } catch {
        setError(tRef.current("failedToSaveOrderDetails"));
        return { success: false, fieldErrors: {} };
      }
    },
    [reloadOrderFields],
  );

  // Handle delivery rate selection
  const handleDeliveryRateSelect = useCallback(
    async (fulfillmentId: string, rateId: string) => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return;

      setProcessing(true);
      setError(null);

      let trackingOrder: Cart | null = null;
      let trackingRateName: string | undefined;

      try {
        const result = await selectDeliveryRate(
          currentOrder.id,
          fulfillmentId,
          rateId,
        );
        if (!result.success) {
          setError(result.error || tRef.current("failedToSelectRate"));
        } else if (result.cart) {
          setCart(result.cart);

          const selectedRate = result.cart.fulfillments
            ?.flatMap((s) => s.delivery_rates || [])
            ?.find((r) => r.id === rateId);
          trackingOrder = result.cart;
          trackingRateName = selectedRate?.name;
        }
      } catch {
        setError(tRef.current("generalError"));
      } finally {
        setProcessing(false);
      }

      if (trackingOrder) {
        try {
          trackAddShippingInfo(trackingOrder, trackingRateName);
        } catch {
          // Analytics should never break checkout flow
        }
      }
    },
    [],
  );

  // Handle billing address update (called by PaymentSection before gateway
  // confirmation). Tax can follow the billing address, so the re-priced cart
  // is shown and handed back.
  const handleUpdateBillingAddress = useCallback(
    async (data: {
      billing_address?: CartAddressParams;
      use_shipping?: boolean;
    }): Promise<Cart | null> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return null;

      setError(null);

      try {
        const updateResult = await updateOrderAddresses(currentOrder.id, {
          ...(data.billing_address && {
            billing_address: data.billing_address,
          }),
          ...(data.use_shipping && { use_shipping: data.use_shipping }),
        });

        if (!updateResult.success) {
          setError(updateResult.error || tRef.current("failedToSaveBilling"));
          return null;
        }

        setCart(updateResult.cart);
        return updateResult.cart;
      } catch {
        setError(tRef.current("failedToSaveBillingRetry"));
        return null;
      }
    },
    [],
  );

  // Handle payment completion (called by PaymentSection after payment is confirmed)
  const handlePaymentComplete = useCallback(
    async (result: PaymentCompleteResult): Promise<boolean> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return false;

      setError(null);

      // A failed completion can return the payment of a cart changed in
      // another tab, so show the cart the buyer now pays for.
      const showCurrentCart = async () => {
        const shown = cartRef.current;
        try {
          const fresh = await getCheckoutOrder(currentOrder.id);
          // A cart set meanwhile, such as a discount applied, is newer than this read.
          if (!fresh || cartRef.current !== shown) return;
          if (fresh.current_step === "complete") {
            routerRef.current.push(
              `${basePath}/order-placed/${currentOrder.id}`,
            );
            return;
          }
          setCart(fresh);
        } catch {
          // Best-effort: keep the cart on screen.
        }
      };

      try {
        // For session-based payments, complete the payment session first
        if (result.type === "session") {
          const sessionResult = await completeCheckoutPaymentSession(
            currentOrder.id,
            result.sessionId,
            result.sessionResult
              ? { session_result: result.sessionResult }
              : undefined,
          );

          if (!sessionResult.success) {
            setError(
              sessionResult.error ||
                tRef.current("failedToCompletePaymentSession"),
            );
            // Pay stays disabled until the buyer sees the cart they now pay for.
            await showCurrentCart();
            setProcessing(false);
            return false;
          }
        }
        // For direct payments, the payment was already created in PaymentSection

        try {
          trackAddPaymentInfo(currentOrder);
        } catch {
          // Analytics should never break checkout flow
        }

        // Complete the order — if the backend already completed it during
        // session completion, completeCheckoutOrder handles 403/422 gracefully.
        const completeResult = await completeCheckoutOrder(currentOrder.id);
        if (!completeResult.success) {
          setError(
            completeResult.error || tRef.current("failedToCompleteOrder"),
          );
          await showCurrentCart();
          setProcessing(false);
          return false;
        }

        // Cache the completed order for the thank-you page
        if (completeResult.order) {
          const { cacheCompletedOrder } = await import(
            "@/lib/utils/completed-order-cache"
          );
          cacheCompletedOrder(currentOrder.id, completeResult.order);
        }

        routerRef.current.push(`${basePath}/order-placed/${currentOrder.id}`);
        return true;
      } catch {
        setError(tRef.current("generalError"));
        setProcessing(false);
        return false;
      }
    },
    [basePath],
  );

  // Fetch states for a country
  const fetchStates = useCallback(async (countryIso: CountryCode) => {
    try {
      const country = await getCountry(countryIso);
      return country.states || [];
    } catch {
      return [];
    }
  }, []);

  // Update a saved address
  const handleUpdateSavedAddress = useCallback(
    async (id: string, data: AddressUpdateParams): Promise<Address> => {
      const result = await updateAddress(id, data);

      if (!result.success) {
        throw new Error(result.error || tRef.current("failedToSaveAddress"));
      }

      if (!result.address) {
        throw new Error(tRef.current("generalError"));
      }

      return result.address;
    },
    [],
  );

  // Validate and pay — single "Pay now" action
  const validateAndPay = async () => {
    const shownCart = shownCartRef.current;
    shownCartRef.current = null;
    if (placingOrderRef.current) return;
    placingOrderRef.current = true;
    try {
      await placeOrder(shownCart);
    } finally {
      placingOrderRef.current = false;
    }
  };

  const placeOrder = async (pressedOnCart: Cart | null) => {
    if (!cart) return;
    const shownCart = pressedOnCart ?? cart;

    setSectionErrors({});
    setOrderFieldErrors({});
    setError(null);

    if (!isAuthenticated && !policyConsent) {
      setPolicyError(true);
      setError(t("policyConsentRequired"));
      document
        .getElementById("policy-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("policy-consent")?.focus();
      return;
    }

    // The press may have started an address save by moving focus out of the
    // address block, and an earlier one may have been refused. The address
    // block waits for its saves, then sends what it shows if the cart does
    // not hold it yet; Place Order stops when that fails, as the cart still
    // holds another address. The error is set again because a failure may
    // have settled before this handler cleared the banner.
    const addressResult = await addressRef.current?.flush();
    if (addressResult?.error) {
      // The banner scrolls itself into view when it is set.
      setError(addressResult.error);
      return;
    }

    // The typed reference may not have reached the cart yet, so write it
    // before the cart is re-read. A failed write stops the checkout: the order
    // would otherwise be placed with the reference the buyer was replacing, or
    // none at all, which no requirement would catch.
    if ((await purchaseOrderRef.current?.flush()) === false) return;

    // Likewise the order fields: what is typed has to be on the cart before
    // its requirements are read, and a refused value stops the payment.
    if ((await orderFieldsRef.current?.flush()) === false) {
      scrollToSection("order-fields");
      return;
    }

    // A signed-in customer's email sits in a locked field that never blurs, so
    // it reaches the cart only alongside an address save. When nothing has
    // been saved since checkout loaded (a reload onto a cart that already has
    // an address), write it here so the order isn't refused for a missing
    // email.
    const accountEmail = isAuthenticated ? user?.email : undefined;
    if (accountEmail && cart.email !== accountEmail) {
      let emailResult: Awaited<ReturnType<typeof updateOrderAddresses>>;
      try {
        emailResult = await updateOrderAddresses(cart.id, {
          email: accountEmail,
        });
      } catch {
        setError(t("generalError"));
        return;
      }
      if (!emailResult.success) {
        setError(emailResult.error || t("generalError"));
        return;
      }
    }

    // Refresh cart to get latest requirements
    const freshOrder = await getCheckoutOrder(cart.id);
    if (!freshOrder) {
      setError(t("failedToLoadCheckout"));
      return;
    }
    setCart(freshOrder);

    // Fields that failed to load get one more try, so a passing blip doesn't
    // leave a required field without an input.
    const currentOrderFields = orderFields.failed
      ? ((await reloadOrderFields()) ?? orderFields)
      : orderFields;

    // Check requirements — skip only the payment itself, which the
    // PaymentSection imperative submit takes (the payment is created at
    // confirmation time). Everything else, including what the server files
    // under the payment step such as required order fields, must be met
    // before the card is charged: completion refuses the order otherwise,
    // leaving the payment taken.
    const prePaymentReqs = (freshOrder.requirements || []).filter(
      (req) => !isPaymentRequirement(req),
    );

    // Pressing Place Order moves focus out of the address block, which saves
    // the address and has the server pick a delivery the buyer has not seen.
    // Reported with any other unmet requirement: the cart set below becomes
    // what the next press compares against, so this press is the only one
    // that can tell.
    const deliveryChanged =
      !isDigitalOnly(freshOrder.fulfillments) &&
      deliveryFingerprint(freshOrder) !== deliveryFingerprint(shownCart);

    if (prePaymentReqs.length > 0 || deliveryChanged) {
      const errorsBySection: Record<string, string[]> = {};
      const errorsByOrderField: Record<string, string[]> = {};
      const orderFieldKeys = new Set(
        currentOrderFields.definitions.map((definition) => definition.full_key),
      );

      for (const req of prePaymentReqs) {
        // A line's own required field shares the code but names its line;
        // it is not an order field, so it never goes beside those inputs.
        const isOrderFieldReq =
          req.code === CUSTOM_FIELD_REQUIRED && !req.line_item_id;
        // With the fields unreadable, a required one is reported where they
        // would be, beside the offer to load them again.
        if (isOrderFieldReq && currentOrderFields.failed) {
          errorsBySection["order-fields"] = [
            ...(errorsBySection["order-fields"] ?? []),
            req.message,
          ];
          continue;
        }
        if (isOrderFieldReq && orderFieldKeys.has(req.field)) {
          errorsByOrderField[req.field] = [
            ...(errorsByOrderField[req.field] ?? []),
            req.message,
          ];
          errorsBySection["order-fields"] ??= [];
          continue;
        }

        // Map requirement steps to section IDs.
        const sectionId =
          req.field === "po_number" && freshOrder.po_number_required
            ? "po"
            : req.step === "address"
              ? "address"
              : req.step === "delivery"
                ? "shipping"
                : req.step;
        if (!errorsBySection[sectionId]) {
          errorsBySection[sectionId] = [];
        }
        errorsBySection[sectionId].push(req.message);
      }

      if (deliveryChanged) {
        errorsBySection.shipping = [
          t("chooseDeliveryMethod"),
          ...(errorsBySection.shipping ?? []),
        ];
      }

      setSectionErrors(errorsBySection);
      setOrderFieldErrors(errorsByOrderField);

      // A requirement this page has no section for (the cart step's, for
      // one) still has to be read somewhere, or Pay Now would do nothing
      // visible.
      const unplaced = Object.entries(errorsBySection)
        .filter(
          ([sectionId]) =>
            !document.getElementById(`checkout-section-${sectionId}`),
        )
        .flatMap(([, messages]) => messages);
      if (unplaced.length > 0) {
        // The banner scrolls itself into view when it is set.
        setError(unplaced.join(" "));
      }
      if (deliveryChanged) {
        // Focuses the selected delivery once the fresh options render.
        setErrorSection("shipping");
      } else if (unplaced.length === 0) {
        scrollToSection(Object.keys(errorsBySection)[0]);
      }

      return;
    }

    // All requirements met — submit payment
    if (!paymentRef.current) {
      setError(t("failedToInitPayment"));
      return;
    }

    setProcessing(true);
    await paymentRef.current.submit();
    // PaymentSection handles setProcessing(false) on error internally
  };

  function scrollToSection(sectionId: string | undefined): void {
    if (!sectionId) return;
    document
      .getElementById(`checkout-section-${sectionId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Loading state — only shown when no initial data (client-side navigation).
  // When initialData is provided (SSR), skip the authLoading check since
  // we already know isAuthenticated from the server.
  if (loading || (!initialData && authLoading)) {
    return (
      <div className="animate-pulse space-y-9 motion-reduce:animate-none">
        <div className="space-y-5">
          <div className="h-6 w-1/3 bg-muted" />
          <div className="h-12 bg-muted" />
        </div>
        <div className="space-y-4">
          <div className="h-6 w-1/4 bg-muted" />
          <div className="h-12 bg-muted" />
          <div className="h-12 bg-muted" />
          <div className="h-12 bg-muted" />
        </div>
      </div>
    );
  }

  // Error state (no cart loaded)
  if (error && !cart) {
    return (
      <section className="flex flex-col items-center justify-center py-12 text-center">
        <h1 className="mt-4 text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
          {t("checkoutError")}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-body font-light text-muted-foreground">
          {error}
        </p>
        <Button className="mt-7 min-w-52 px-8" asChild>
          <Link href={`${basePath}/cart`}>{t("returnToCart")}</Link>
        </Button>
      </section>
    );
  }

  if (!cart) return null;

  // Empty cart
  if (!cart.items || cart.items.length === 0) {
    return (
      <section className="flex flex-col items-center justify-center py-12 text-center">
        <h1 className="mt-4 text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
          {t("emptyCart")}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-body font-light text-muted-foreground">
          {t("emptyCartDescription")}
        </p>
        <Button className="mt-7 min-w-56 px-8" asChild>
          <Link href={`${basePath}/products`}>{tc("continueShopping")}</Link>
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-9">
      {/* Error banner */}
      {error && (
        <div
          ref={errorBannerRef}
          role="alert"
          className="scroll-mt-6 border border-destructive bg-muted px-4 py-3"
        >
          <p className="flex items-center gap-2 text-body font-light text-destructive">
            <CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
            {error}
          </p>
        </div>
      )}

      {/* Express checkout for guests */}
      {!isAuthenticated && canOfferExpressCheckout(cart) && (
        // Stays mounted while no express method is available, so it can detect
        // one; `contents` keeps the empty wrapper out of the section spacing.
        // Its heading and frame show from the first paint, so the form below
        // does not move when the buttons arrive.
        <div className={expressAvailable === false ? "contents" : "space-y-3"}>
          {expressAvailable !== false && (
            <p className="text-center text-sm font-light text-muted-foreground">
              {t("expressCheckout")}
            </p>
          )}
          <ExpressCheckoutButton
            cart={cart}
            basePath={basePath}
            onComplete={async () => {
              await loadOrder();
            }}
            onProcessingChange={setProcessing}
            onAvailabilityChange={setExpressAvailable}
            maxColumns={2}
            showDivider
          />
        </div>
      )}

      {/* Checkout form sections — dimmed & disabled while a payment is
          processing. A step the shopper must complete in the payment form
          keeps the rest locked but undimmed, and only that form takes input. */}
      <div
        className={cn(
          "relative space-y-9",
          processing && "pointer-events-none select-none",
          processing && !shopperAction && "opacity-50",
        )}
      >
        {/* Contact + Delivery */}
        <div id="checkout-section-address" className="scroll-mt-8">
          <AddressSection
            ref={addressRef}
            cart={cart}
            countries={countries}
            selectableAddresses={selectableAddresses}
            isAuthenticated={isAuthenticated}
            signInUrl={`${basePath}/account?redirect=${encodeURIComponent(pathname)}`}
            fetchStates={fetchStates}
            onEmailBlur={handleEmailBlur}
            onAutoSave={handleAutoSave}
            // Editing stays available for the buyer's own entries; the
            // selector withholds it from the company group, whose rows the
            // customer address endpoint would refuse to write.
            onUpdateSavedAddress={
              isAuthenticated ? handleUpdateSavedAddress : undefined
            }
            shippingRequired={!digitalOnly}
            errors={sectionErrors.address}
            saving={saving}
            processing={processing}
            user={user}
          />
        </div>

        {/* Purchase order — company buyers only, and mandatory for a company
            that requires one. */}
        {(cart.company_id || cart.po_number_required) && (
          <div id="checkout-section-po" className="scroll-mt-8">
            <PurchaseOrderSection
              ref={purchaseOrderRef}
              cart={cart}
              onSave={handleSavePoNumber}
              processing={processing}
              errors={sectionErrors.po}
            />
          </div>
        )}

        {/* Shipping method — none to choose for digital deliveries */}
        {!digitalOnly && (
          <div id="checkout-section-shipping" className="scroll-mt-8">
            <DeliveryMethodSection
              fulfillments={fulfillments}
              currency={cart.currency}
              onDeliveryRateSelect={handleDeliveryRateSelect}
              processing={processing}
              errors={sectionErrors.shipping}
            />
          </div>
        )}

        {/* Order fields the merchant asks shoppers to fill in */}
        {orderFields.failed && (
          <div id="checkout-section-order-fields" className="scroll-mt-8">
            <OrderFieldsUnavailable
              errors={sectionErrors["order-fields"]}
              onRetry={retryOrderFields}
            />
          </div>
        )}
        {orderFields.definitions.length > 0 && (
          <div id="checkout-section-order-fields" className="scroll-mt-8">
            <OrderFieldsSection
              key={cart.id}
              ref={orderFieldsRef}
              definitions={orderFields.definitions}
              initialValues={orderFields.values}
              onSave={handleSaveOrderFields}
              processing={processing}
              errors={orderFieldErrors}
            />
          </div>
        )}

        {/* Payment */}
        <div id="checkout-section-payment" className="scroll-mt-8">
          <PaymentSection
            ref={paymentRef}
            cart={cart}
            countries={countries}
            isAuthenticated={isAuthenticated}
            fetchStates={fetchStates}
            onUpdateBillingAddress={handleUpdateBillingAddress}
            onPaymentComplete={handlePaymentComplete}
            onCartChange={setCart}
            processing={processing}
            setProcessing={setProcessing}
            onSessionMethodChange={setIsSessionPayment}
            onShopperActionChange={setShopperAction}
            onUseShippingForBillingChange={handleUseShippingForBillingChange}
            shippingRequired={!digitalOnly}
            errors={sectionErrors.payment}
          />
        </div>

        <div className="space-y-4">
          {/* Policy consent — guests only, authenticated users accepted at
              registration */}
          {!isAuthenticated && (
            <PolicyConsent
              checked={policyConsent}
              onCheckedChange={(checked) => {
                setPolicyConsent(checked);
                if (checked) setPolicyError(false);
              }}
              error={policyError}
            />
          )}

          {/* Pay now button */}
          <Button
            type="button"
            onPointerDown={(e) => {
              if (e.button === 0) shownCartRef.current = cart;
            }}
            onPointerLeave={() => {
              shownCartRef.current = null;
            }}
            onPointerCancel={() => {
              shownCartRef.current = null;
            }}
            onClick={validateAndPay}
            disabled={processing}
            // Paying is the shopper's call: a browser agent may not press it.
            data-agent-confirm={
              isSessionPayment ? t("payNow") : t("placeOrder")
            }
            className="w-full"
          >
            {processing ? (
              <>
                <Loader2
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin motion-reduce:animate-none"
                />
                {tc("processing")}
              </>
            ) : isSessionPayment ? (
              t("payNow")
            ) : (
              t("placeOrder")
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPageContent(props: CheckoutPageContentProps) {
  return (
    <Suspense>
      <CheckoutPageContentInner {...props} />
    </Suspense>
  );
}
