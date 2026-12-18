"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AddressBlock } from "@/components/order/AddressBlock";
import {
  DeclinedPayment,
  FailedPaymentNotice,
} from "@/components/order/FailedPayment";
import { OrderTotals } from "@/components/order/OrderTotals";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { PickupLocation } from "@/components/order/PickupLocation";
import { Button } from "@/components/ui/button";
import { CircleCheckBig, Package } from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import { useCheckout } from "@/contexts/CheckoutContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { trackPurchase } from "@/lib/analytics/gtm";
import { getCompletedOrder } from "@/lib/data/checkout";
import { getCachedCompletedOrder } from "@/lib/utils/completed-order-cache";
import { extractBasePath } from "@/lib/utils/path";
import { lineItemAmount } from "@/lib/utils/price";
import {
  type CompletedPurchase,
  pickupLocation,
  toPurchase,
} from "@/lib/utils/purchase";

interface OrderPlacedPageProps {
  params: Promise<{
    id: string;
    country: string;
    locale: string;
  }>;
}

export default function OrderPlacedPage({ params }: OrderPlacedPageProps) {
  const { id: cartId } = use(params);
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const { setSummaryContent, setSummaryTotal } = useCheckout();
  const t = useTranslations("orderPlaced");
  const tc = useTranslations("common");
  const formatMoney = useFormatMoney();

  const [result, setResult] = useState<CompletedPurchase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"orderNotFound" | "failedToLoad" | null>(
    null,
  );

  // Clear sidebar summary
  useEffect(() => {
    setSummaryContent(null);
    setSummaryTotal(null);
  }, [setSummaryContent, setSummaryTotal]);

  // Track whether we've already loaded the order to avoid re-fetching
  // after the cart token cookie is cleared by CartProvider
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    let cancelled = false;

    async function loadOrder() {
      try {
        // Try cached order first (from the completion response),
        // fall back to API for page refreshes.
        const cached = getCachedCompletedOrder(
          cartId,
        ) as CompletedPurchase | null;
        const orderData = cached ?? (await getCompletedOrder(cartId));
        if (cancelled) return;

        loadedRef.current = true;

        if (orderData) {
          setResult(orderData);
          try {
            trackPurchase(orderData);
          } catch {
            // Analytics failure must not break the order confirmation UX
          }
        } else {
          setError("orderNotFound");
        }
        setLoading(false);
      } catch {
        if (!cancelled) {
          loadedRef.current = true;
          setError("failedToLoad");
          setLoading(false);
        }
      }
    }

    loadOrder();

    return () => {
      cancelled = true;
    };
  }, [cartId]);

  // One checkout, whether it produced one order or one per seller.
  const purchase = useMemo(
    () => (result ? toPurchase(result) : null),
    [result],
  );

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-checkout animate-pulse space-y-10 px-6 py-8 motion-reduce:animate-none lg:px-14 lg:py-10">
        <div className="space-y-4 border-b border-border pb-8">
          <div className="mx-auto h-16 w-16 rounded-full bg-muted" />
          <div className="mx-auto h-4 w-1/4 bg-muted" />
          <div className="mx-auto h-8 w-1/2 bg-muted" />
          <div className="mx-auto h-4 w-1/3 bg-muted" />
        </div>
        <div className="h-64 bg-muted" />
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] w-full max-w-checkout flex-col items-center justify-center px-6 py-14 text-center lg:px-14">
        <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
          {t(error || "orderNotFound")}
        </h1>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button className="min-w-52 px-8" asChild>
            <Link href={`${basePath}/`}>{tc("continueShopping")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const customerName =
    purchase.billing_address?.full_name ||
    purchase.shipping_address?.full_name ||
    "";
  const showShippingAddress =
    !!purchase.shipping_address && !purchase.pickup_only;
  const showPayments = purchase.payments.length > 0 || !!purchase.failedPayment;

  return (
    <div className="mx-auto w-full max-w-checkout space-y-10 px-6 py-8 lg:px-14 lg:py-10">
      {/* Success Header */}
      <header className="space-y-4 border-b border-border pb-8 text-center">
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-border bg-muted">
            <CircleCheckBig
              aria-hidden="true"
              className="h-8 w-8 text-foreground"
            />
          </div>
        </div>
        <p className="text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
          {t("orderNumber", { number: purchase.number })}
        </p>
        <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
          {customerName
            ? t("thanksForOrder", { name: customerName.split(" ")[0] })
            : t("thanksForOrderAnonymous")}
        </h1>
        {purchase.po_number && (
          <p className="text-body font-light text-muted-foreground">
            {t("poNumber", { number: purchase.po_number })}
          </p>
        )}
        <p className="mx-auto max-w-md text-body font-light text-muted-foreground">
          {t("emailConfirmation")}
        </p>
        {purchase.split && (
          <p className="text-body font-light text-muted-foreground">
            {t("splitDeliveries", { count: purchase.segments.length })}
          </p>
        )}
        {purchase.email && (
          <p className="text-body font-light text-muted-foreground">
            {t("confirmationSentTo")}{" "}
            <span className="font-normal text-foreground">
              {purchase.email}
            </span>
          </p>
        )}
      </header>

      {purchase.failedPayment && (
        <FailedPaymentNotice payment={purchase.failedPayment} />
      )}

      {/* Order Items */}
      <section className="space-y-5">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {t("orderItems")}
        </h2>

        {/* One block per order the checkout produced — a single-seller checkout
            has exactly one, so it reads as a plain list. */}
        <div className="space-y-5">
          {purchase.segments.map((segment, index) => (
            <div key={segment.id} className="space-y-3">
              {purchase.split && (
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
                    {t("deliveryOf", {
                      index: index + 1,
                      count: purchase.segments.length,
                    })}
                  </h3>
                  <span className="text-sm font-light text-muted-foreground">
                    {segment.number}
                  </span>
                </div>
              )}
              <ul className="divide-y divide-border border border-border">
                {segment.items.map((item) => {
                  const productHref = `${basePath}/products/${item.slug}`;
                  return (
                    <li key={item.id} className="flex gap-4 px-5 py-5">
                      {/* The name link below carries the accessible name;
                          this one repeats it for pointer users only. */}
                      <Link
                        href={productHref}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="h-[4.875rem] w-16 shrink-0 bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <span className="relative block h-full w-full overflow-hidden bg-muted">
                          <ProductImage
                            src={item.thumbnail_url}
                            alt={item.name}
                            fill
                            sizes="64px"
                            className="h-full w-full object-cover object-center"
                            iconClassName="w-5 h-5"
                          />
                        </span>
                      </Link>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-body font-light text-foreground">
                          <Link
                            href={productHref}
                            className="block transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            {item.name}
                          </Link>
                        </h3>
                        {item.options_text && (
                          <p className="mt-1 text-sm font-light text-muted-foreground">
                            {item.options_text}
                          </p>
                        )}
                        <p className="text-sm font-light text-muted-foreground">
                          {t("qty", { quantity: item.quantity })}
                        </p>
                      </div>
                      <div className="shrink-0 pt-0.5 text-right text-body font-light text-foreground">
                        {formatMoney(lineItemAmount(item), item.currency)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Shipping, payment and addresses */}
      {(purchase.fulfillments.length > 0 ||
        showPayments ||
        showShippingAddress ||
        purchase.billing_address) && (
        <section className="space-y-5">
          <h2 className="text-xl font-light tracking-tight text-foreground">
            {t("orderDetails")}
          </h2>
          <div className="space-y-6 border border-border p-5 sm:p-6">
            {/* Shipping Method */}
            {purchase.fulfillments.length > 0 && (
              <DetailGroup title={t("shippingMethod")}>
                <div className="space-y-4">
                  {purchase.fulfillments.map((fulfillment) => {
                    const location = pickupLocation(fulfillment);
                    return (
                      <div
                        key={fulfillment.id}
                        className="flex items-start gap-3 border border-border px-4 py-4 text-body font-light text-muted-foreground"
                      >
                        <Package
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
                        />
                        <div className="space-y-1">
                          <p className="font-normal text-foreground">
                            {fulfillment.delivery_method?.name ||
                              t("standardShipping")}
                          </p>
                          <p>
                            {formatMoney(fulfillment.cost, purchase.currency)}
                          </p>
                          {location && <PickupLocation location={location} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </DetailGroup>
            )}

            {/* Payment Information */}
            {showPayments && (
              <DetailGroup
                title={t("payment")}
                separated={purchase.fulfillments.length > 0}
              >
                <div className="space-y-3">
                  {purchase.payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="border border-border px-4 py-4"
                    >
                      <PaymentInfo
                        payment={payment}
                        currency={purchase.currency}
                        giftCardTotal={purchase.totals.gift_card_total}
                      />
                    </div>
                  ))}
                  {purchase.failedPayment && (
                    <div className="border border-border px-4 py-4">
                      <DeclinedPayment
                        payment={purchase.failedPayment}
                        currency={purchase.currency}
                      />
                    </div>
                  )}
                </div>
              </DetailGroup>
            )}

            {showShippingAddress && purchase.shipping_address && (
              <DetailGroup
                title={t("shippingAddress")}
                separated={purchase.fulfillments.length > 0 || showPayments}
              >
                <AddressBlock address={purchase.shipping_address} />
              </DetailGroup>
            )}

            {purchase.billing_address && (
              <DetailGroup
                title={t("billingAddress")}
                separated={
                  purchase.fulfillments.length > 0 ||
                  showPayments ||
                  showShippingAddress
                }
              >
                <AddressBlock address={purchase.billing_address} />
              </DetailGroup>
            )}
          </div>
        </section>
      )}

      {/* Totals */}
      <section className="space-y-3 border border-border p-5">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {t("orderSummary")}
        </h2>
        <OrderTotals order={purchase.totals} />
      </section>

      {/* Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button className="min-w-52 px-8" asChild>
          <Link href={`${basePath}/`}>{t("backToStorefront")}</Link>
        </Button>
        <Button variant="secondary" className="min-w-52 px-8" asChild>
          <Link href={`${basePath}/products`}>{tc("continueShopping")}</Link>
        </Button>
      </div>
    </div>
  );
}

function DetailGroup({
  title,
  separated = false,
  children,
}: {
  title: string;
  separated?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        separated ? "space-y-3 border-t border-border pt-6" : "space-y-3"
      }
    >
      <h3 className="text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </div>
  );
}
