"use client";

import type {
  Address,
  AddressUpdateParams,
  Cart,
  CartAddressParams,
  Country,
  CountryCode,
} from "@spree/sdk";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AddressSection,
  type AddressSectionHandle,
} from "@/components/checkout/AddressSection";
import { BuyingForSection } from "@/components/checkout/BuyingForSection";
import { CompanyObstacleNotice } from "@/components/checkout/CompanyObstacleNotice";
import { DeliveryMethodSection } from "@/components/checkout/DeliveryMethodSection";
import { ExpressCheckoutButton } from "@/components/checkout/ExpressCheckoutButton";
import {
  type OrderFieldsSaveResult,
  OrderFieldsSection,
  type OrderFieldsSectionHandle,
  OrderFieldsUnavailable,
} from "@/components/checkout/OrderFieldsSection";
import {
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
import { useStore } from "@/contexts/StoreContext";
import { track } from "@/lib/analytics";
import {
  asksForPurchaseOrder,
  billingFollowsShipping,
  type CheckoutOrderFields,
  canPlaceOrder,
  cartItemsFingerprint,
  companyObstacle,
  deliveryChanged,
  isCheckoutComplete,
  isCompanyRefusal,
  isDigitalOnly,
  removedItemMessages,
  requirementMessages,
} from "@/lib/checkout";
import type { RouteCountry } from "@/lib/codes";
import { type BuyingChoices, buyingForView, cartBuyer } from "@/lib/companies";
import type { CustomFieldEntry } from "@/lib/custom-fields";
import { updateAddress } from "@/lib/data/addresses";
import { getBuyingChoices, setCartCompany } from "@/lib/data/buying-for";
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
import { whileReplacingCart } from "@/lib/utils/cart-lock";
import { canOfferExpressCheckout } from "@/lib/utils/express-checkout";
import { extractBasePath } from "@/lib/utils/path";
import { CheckoutSidebar } from "./CheckoutSidebar";
import type { CheckoutInitialData } from "./page";

const NO_ORDER_FIELDS: CheckoutOrderFields = {
  definitions: [],
  values: {},
  failed: false,
};

interface CheckoutPageContentProps {
  cartId: string;
  urlCountry: RouteCountry;
  initialData: CheckoutInitialData | null;
}

/** Brings a message above the form into view, when it is out of it. */
function scrollToNotice(notice: HTMLElement | null): void {
  notice?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
  const { cart: contextCart, refreshCart } = useCart();
  const t = useTranslations("checkout");
  const tc = useTranslations("common");
  const tb = useTranslations("buyingFor");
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
  const [buyingChoices, setBuyingChoices] = useState<BuyingChoices | null>(
    initialData?.buyingChoices ?? null,
  );
  // Counts the changes of who the purchase is for. The sections that keep what
  // they were opened with (addresses, purchase order, payment) start over.
  const [buyerVersion, setBuyerVersion] = useState(0);
  // The company those sections were opened for. `cart` can name another one
  // before they start over: any save answers with the cart as another tab left
  // it.
  const shownCompanyRef = useRef(initialData?.cart?.company_id);
  const [isAuthenticated, setIsAuthenticated] = useState(
    initialData?.isAuthenticated ?? false,
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(paymentError);
  const [processing, setProcessing] = useState(false);
  // A step the payment form shows for the shopper, such as a 3D Secure
  // challenge, while the payment is processing.
  const [shopperAction, setShopperAction] = useState(false);
  // Unknown until the gateway reports the browser's wallets; its place is held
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
  // The code of the last payment or order Spree refused.
  const [refusal, setRefusal] = useState<string | null>(null);
  const { companyRegistration } = useStore();
  const buyer = cart && buyingChoices ? cartBuyer(cart, buyingChoices) : null;
  const undecided = buyer?.kind === "undecided";
  const obstacle = cart
    ? companyObstacle(cart, { companyRegistration, refusal, undecided })
    : null;
  const obstacleRef = useRef<HTMLDivElement>(null);
  // It sits above the form, out of sight of Place Order, which can be what
  // brought it.
  useEffect(() => {
    if (obstacle) scrollToNotice(obstacleRef.current);
  }, [obstacle]);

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
  // Reports the shopper's email: the cart's own when checkout opens, otherwise
  // the first one saved here, whether alone or together with the address. A
  // later correction names the shopper again and nothing more.
  const emailProvidedRef = useRef(false);
  const identifiedEmailRef = useRef<string | null>(null);
  const reportEmail = useCallback(
    (checkoutCart: Cart | null | undefined) => {
      const email = checkoutCart?.email;
      if (!email) return;
      if (email !== identifiedEmailRef.current) {
        identifiedEmailRef.current = email;
        track({ type: "customer_identified", email });
      }
      if (emailProvidedRef.current) return;
      emailProvidedRef.current = true;
      track({ type: "checkout_email_provided", cart: checkoutCart, basePath });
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

  // Set once a wallet has written its address to the cart, until the form's
  // own is known to be back. A cancelled wallet leaves a stand-in there that
  // this page never sees, and the order would ship and bill to it.
  const walletWroteAddressRef = useRef(false);

  const errorBannerRef = useRef<HTMLDivElement>(null);
  const policyErrorRef = useRef(policyError);
  policyErrorRef.current = policyError;
  // The banner sits above the form, out of sight of Place Order; the consent
  // checkbox scrolls to its own error instead.
  useEffect(() => {
    if (!error || policyErrorRef.current) return;
    scrollToNotice(errorBannerRef.current);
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
        authStatus && loadedCart && !isCheckoutComplete(loadedCart)
          ? ((await adoptSoleStandingCompany(loadedCart)) ?? loadedCart)
          : loadedCart;

      // The list follows the cart: a company named since the last load changes
      // which addresses may be offered. Guests keep no book and the call needs
      // a customer JWT, so skip it rather than spend a failing round-trip on
      // every refresh.
      const [addresses, choices] =
        authStatus && cartData
          ? await Promise.all([
              getCartAddresses(cartData.id),
              getBuyingChoices(),
            ])
          : [[], null];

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

      if (isCheckoutComplete(cartData)) {
        routerRef.current.push(`${basePath}/order-placed/${cartId}`);
        return;
      }

      // Read after the cart, which it reads again for the saved values.
      const fields = await getCheckoutOrderFields(cartData.id);

      setCart(cartData);
      shownCompanyRef.current = cartData.company_id;
      setOrderFields(fields);
      setCountries(countriesData.data);
      setSelectableAddresses(addresses);
      setBuyingChoices(choices);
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
      // Report checkout_started for SSR-loaded data
      if (!beginCheckoutFiredRef.current && initialData.cart) {
        track({ type: "checkout_started", cart: initialData.cart });
        reportEmail(initialData.cart);
        beginCheckoutFiredRef.current = true;
      }
      return;
    }
    loadOrder().then((cartData) => {
      if (cartData && !beginCheckoutFiredRef.current) {
        track({ type: "checkout_started", cart: cartData });
        reportEmail(cartData);
        beginCheckoutFiredRef.current = true;
      }
    });
  }, [initialData, loadOrder, reportEmail]);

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
  // alone, so the address form keeps typed input. A cart that is now for
  // another company starts those sections over instead.
  //
  // Synced once per context fingerprint: a refresh after a failed payment can
  // show line items another tab changed before CartContext sees them, and
  // refetching on every resulting `cart` change would never stop.
  const syncedContextFingerprintRef = useRef<string | null>(null);
  // The company CartContext last named. Only a change of it is a sign that the
  // cart page chose another: checkout names one before CartContext hears of it.
  const contextCompanyRef = useRef<string | null | undefined>(undefined);
  const showSyncedCart = useEffectEvent(async (fresh: Cart): Promise<void> => {
    if (fresh.company_id !== shownCompanyRef.current) {
      await showForNewBuyer(fresh);
    } else {
      setCart(fresh);
    }
  });
  useEffect(() => {
    if (!contextCart || contextCart.id !== cartId) return;
    const contextFingerprint = cartItemsFingerprint(contextCart);
    const itemsChanged =
      contextFingerprint !== cartItemsFingerprint(cart) &&
      syncedContextFingerprintRef.current !== contextFingerprint;
    const contextCompany = contextCart.company_id;
    const companyChanged =
      contextCompanyRef.current !== undefined &&
      contextCompanyRef.current !== contextCompany &&
      contextCompany !== shownCompanyRef.current;
    if (!companyChanged) contextCompanyRef.current = contextCompany;
    if (!itemsChanged && !companyChanged) return;
    let cancelled = false;
    getCheckoutOrder(cartId)
      .then(async (fresh) => {
        if (cancelled || !fresh) return;
        syncedContextFingerprintRef.current = contextFingerprint;
        contextCompanyRef.current = contextCompany;
        if (isCheckoutComplete(fresh)) {
          routerRef.current.push(`${basePath}/order-placed/${cartId}`);
          return;
        }
        await showSyncedCart(fresh);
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
          reportEmail(result.cart);
        }
      } catch {
        // Email save failure is not critical — will be caught on "Pay now"
      }
    },
    [reportEmail],
  );

  // Handle auto-save (address + email on blur). Resolves with the error when
  // the cart refused the address, which then still holds the one before it.
  const handleAutoSave = useCallback(
    async (addressData: {
      email: string;
      shipping_address?: CartAddressParams;
      shipping_address_id?: string;
    }): Promise<{ error?: string; cart?: Cart }> => {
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
          reportEmail(updateResult.cart);
        }
        return { cart: updateResult.cart };
      } catch {
        const message = tRef.current("generalError");
        setError(message);
        return { error: message };
      } finally {
        setSaving(false);
      }
    },
    [reportEmail],
  );

  // Handle the purchase-order reference. Written on blur, and once more at
  // Place Order only if the field still holds something the cart does not.
  const handleSavePoNumber = useCallback(
    async (poNumber: string): Promise<boolean> => {
      const currentOrder = cartRef.current;
      if (!currentOrder) return false;

      setError(null);

      try {
        let result = await updateCartPoNumber(currentOrder.id, poNumber);
        // Another tab made it a purchase for someone else, and this number is
        // the last buyer's: take it off again. Place Order shows the change.
        if (
          poNumber &&
          result.success &&
          result.cart &&
          result.cart.company_id !== shownCompanyRef.current
        ) {
          result = await updateCartPoNumber(currentOrder.id, "");
        }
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
    // A request that fails, such as offline, leaves the offer to try again.
    await reloadOrderFields().catch(() => undefined);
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
        track({
          type: "delivery_chosen",
          cart: trackingOrder,
          deliveryMethod: trackingRateName,
        });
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
          if (isCheckoutComplete(fresh)) {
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

        track({ type: "payment_chosen", cart: currentOrder });

        // Complete the order — if the backend already completed it during
        // session completion, completeCheckoutOrder handles 403/422 gracefully.
        const completeResult = await completeCheckoutOrder(currentOrder.id);
        if (!completeResult.success) {
          const code = "code" in completeResult ? completeResult.code : null;
          setRefusal(code);
          // The notice about a missing company says more than Spree's message.
          // One already there is scrolled to, because it does not change.
          if (isCompanyRefusal(code)) {
            scrollToNotice(obstacleRef.current);
          } else {
            setError(
              completeResult.error || tRef.current("failedToCompleteOrder"),
            );
          }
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

    // Spree would refuse the payment, unless the obstacle went away since the
    // cart was read: the store approved the company, or the shopper confirmed
    // their email in another tab. A choice Spree asks for can't be made while
    // the companies could not be read, so they are read again as well.
    const choiceUnavailable =
      refusal === "company_selection_required" && !buyingChoices;
    if (
      choiceUnavailable ||
      companyObstacle(cart, { companyRegistration, undecided })
    ) {
      await recheckCompany(cart.id);
      return;
    }

    if (!isAuthenticated && !policyConsent) {
      setPolicyError(true);
      setError(t("policyConsentRequired"));
      document
        .getElementById("policy-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("policy-consent")?.focus();
      return;
    }

    // Opens the order when the cart became one meanwhile, in another tab for
    // one. Spree refuses every write to a placed cart, so a step that fails
    // below asks this before it stops on an error no retry can clear.
    const openPlacedOrder = async (): Promise<boolean> => {
      try {
        if (!isCheckoutComplete(await getCheckoutOrder(cart.id))) return false;
      } catch {
        // The step's own error stands.
        return false;
      }
      routerRef.current.push(`${basePath}/order-placed/${cart.id}`);
      return true;
    };

    // The press may have started an address save by moving focus out of the
    // address block, and an earlier one may have been refused. The address
    // block waits for its saves, then sends what it shows if the cart does
    // not hold it yet; Place Order stops when that fails, as the cart still
    // holds another address. The error is set again because a failure may
    // have settled before this handler cleared the banner.
    // Cleared first, so a wallet writing from here on sets it again and stops
    // the payment below. A cart left by a wallet before a reload has the mark.
    const mayHoldWalletAddress =
      walletWroteAddressRef.current ||
      cart.shipping_address?.quick_checkout === true;
    walletWroteAddressRef.current = false;
    const addressResult = await addressRef.current?.flush(
      mayHoldWalletAddress
        ? () => getCheckoutOrder(cart.id).catch(() => null)
        : undefined,
    );
    if (addressResult?.error) {
      if (mayHoldWalletAddress) walletWroteAddressRef.current = true;
      if (await openPlacedOrder()) return;
      // The banner scrolls itself into view when it is set.
      setError(addressResult.error);
      return;
    }

    // The typed reference may not have reached the cart yet, so write it
    // before the cart is re-read. A failed write stops the checkout: the order
    // would otherwise be placed with the reference the buyer was replacing, or
    // none at all, which no requirement would catch.
    if ((await purchaseOrderRef.current?.flush()) === false) {
      await openPlacedOrder();
      return;
    }

    // Likewise the order fields: what is typed has to be on the cart before
    // its requirements are read, and a refused value stops the payment.
    if ((await orderFieldsRef.current?.flush()) === false) {
      if (await openPlacedOrder()) return;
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
        if (await openPlacedOrder()) return;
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
    // Placed meanwhile, in another tab for one. A placed order lacks nothing,
    // so the checks below would let it be paid for again.
    if (isCheckoutComplete(freshOrder)) {
      routerRef.current.push(`${basePath}/order-placed/${cart.id}`);
      return;
    }
    // Another tab made it a purchase for someone else, at their prices and
    // terms, so the shopper sees those before paying. Not compared with `cart`,
    // which a save may have brought up to date without the shopper being told.
    if (freshOrder.company_id !== shownCompanyRef.current) {
      await showForNewBuyer(freshOrder);
      setError(tb("changedElsewhere"));
      return;
    }
    setCart(freshOrder);

    // Fields that failed to load get one more try, so a passing blip doesn't
    // leave a required field without an input.
    const currentOrderFields = orderFields.failed
      ? ((await reloadOrderFields()) ?? orderFields)
      : orderFields;

    // Everything but the payment itself, which the PaymentSection imperative
    // submit takes, must be met before the card is charged. Pressing Place
    // Order also moves focus out of the address block, which saves the address
    // and can bring a delivery the buyer has not seen; that is reported along
    // with any unmet requirement.
    const isDeliveryChanged = deliveryChanged(shownCart, freshOrder);

    if (!canPlaceOrder(freshOrder) || isDeliveryChanged) {
      const { bySection: errorsBySection, byOrderField: errorsByOrderField } =
        requirementMessages(freshOrder, currentOrderFields);

      if (isDeliveryChanged) {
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
      if (isDeliveryChanged) {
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

    // A wallet opened since the address was settled has replaced it. The next
    // press puts it back.
    if (walletWroteAddressRef.current) {
      setError(t("generalError"));
      return;
    }

    setProcessing(true);
    await paymentRef.current.submit();
    // PaymentSection handles setProcessing(false) on error internally

    // Without a company Spree opens no payment session, so the press ends here
    // with nothing new to show. No notice, no scroll.
    scrollToNotice(obstacleRef.current);
  };

  // Shows a cart that is now for someone else. Its addresses are read first,
  // so the sections that start over open with them.
  const showForNewBuyer = async (next: Cart): Promise<void> => {
    // The cart has changed hands already, so a failed read must not hide it.
    const addresses = isAuthenticated
      ? await getCartAddresses(next.id).catch((): Address[] => [])
      : [];
    setCart(next);
    shownCompanyRef.current = next.company_id;
    setSelectableAddresses(addresses);
    setBuyerVersion((version) => version + 1);
    // Set here too: the address section saves before payment reports it.
    billingFollowsShippingRef.current = true;
    setRefusal(null);
    // So that a later choice on the cart page reads as a change.
    void refreshCart();
  };

  const handleBuyFor = async (companyId: string | null): Promise<void> => {
    // Place Order is settling this cart; its payment must not change hands.
    if (!cart || placingOrderRef.current) return;
    setProcessing(true);
    setError(null);
    setSectionErrors({});
    setOrderFieldErrors({});
    try {
      const result = await whileReplacingCart(() =>
        setCartCompany(cart.id, companyId),
      );
      if (result.success) {
        await showForNewBuyer(result.cart);
        const removed = removedItemMessages(result.cart);
        if (removed.length > 0) setError(removed.join(" "));
        return;
      }
      setSectionErrors({
        company: [
          result.unavailable ? tb("unavailable") : result.error || tb("failed"),
        ],
      });
      // It offered what it no longer should.
      if (result.unavailable) {
        const choices = await getBuyingChoices();
        if (choices) setBuyingChoices(choices);
      }
    } catch {
      setSectionErrors({ company: [tb("failed")] });
    } finally {
      setProcessing(false);
    }
  };

  // Reads the cart again for a shopper a missing company held back. It never
  // goes on to pay: the cart hid its prices until now, so they come first.
  const recheckCompany = async (id: string): Promise<void> => {
    setProcessing(true);
    try {
      const read = await getCheckoutOrder(id);
      if (!read) {
        scrollToNotice(obstacleRef.current);
        return;
      }
      if (isCheckoutComplete(read)) {
        routerRef.current.push(`${basePath}/order-placed/${id}`);
        return;
      }
      // Only an active company can be named, so loading checkout could not.
      const fresh =
        (isAuthenticated ? await adoptSoleStandingCompany(read) : null) ?? read;
      // A failed read keeps the choices on screen: without them the shopper
      // could not name the company the order waits for.
      const choices =
        (isAuthenticated ? await getBuyingChoices() : null) ?? buyingChoices;
      setBuyingChoices(choices);
      if (fresh.company_id !== shownCompanyRef.current) {
        await showForNewBuyer(fresh);
      } else {
        setCart(fresh);
        // The refusal answered the cart as it was: an email confirmed since can
        // leave the company waiting for approval. One that asks for a choice
        // stands until there is something to choose from.
        if (choices || refusal !== "company_selection_required") {
          setRefusal(null);
        }
      }
      const stillUndecided =
        choices !== null && cartBuyer(fresh, choices).kind === "undecided";
      if (
        companyObstacle(fresh, {
          companyRegistration,
          undecided: stillUndecided,
        })
      ) {
        scrollToNotice(obstacleRef.current);
      }
    } catch {
      scrollToNotice(obstacleRef.current);
    } finally {
      setProcessing(false);
    }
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

      {obstacle && (
        <CompanyObstacleNotice
          ref={obstacleRef}
          obstacle={obstacle}
          basePath={basePath}
        />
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
            onCartChange={setCart}
            onAddressWrite={() => {
              walletWroteAddressRef.current = true;
            }}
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
        {/* Who the order is for — company buyers only. First, because it sets
            the prices, the addresses and the terms of all that follows. */}
        {buyer && buyingChoices && buyingForView(buyer, buyingChoices) && (
          <div id="checkout-section-company" className="scroll-mt-8">
            <BuyingForSection
              cart={cart}
              choices={buyingChoices}
              onChoose={handleBuyFor}
              processing={processing}
              errors={sectionErrors.company}
            />
          </div>
        )}

        {/* Contact + Delivery */}
        <div id="checkout-section-address" className="scroll-mt-8">
          <AddressSection
            key={buyerVersion}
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
        {asksForPurchaseOrder(cart) && (
          <div id="checkout-section-po" className="scroll-mt-8">
            <PurchaseOrderSection
              key={buyerVersion}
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
              country={urlCountry}
              processing={processing}
              errors={orderFieldErrors}
            />
          </div>
        )}

        {/* Payment */}
        <div id="checkout-section-payment" className="scroll-mt-8">
          <PaymentSection
            key={buyerVersion}
            ref={paymentRef}
            cart={cart}
            countries={countries}
            isAuthenticated={isAuthenticated}
            fetchStates={fetchStates}
            onUpdateBillingAddress={handleUpdateBillingAddress}
            onPaymentComplete={handlePaymentComplete}
            onCartChange={setCart}
            onPaymentRefused={setRefusal}
            processing={processing}
            setProcessing={setProcessing}
            onSessionMethodChange={setIsSessionPayment}
            onShopperActionChange={setShopperAction}
            onUseShippingForBillingChange={handleUseShippingForBillingChange}
            shippingRequired={!digitalOnly}
            buyerChanged={buyerVersion > 0}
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
