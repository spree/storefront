import type { LocaleCode, Order, OrderGroup } from "@spree/sdk";
import { formatMoney } from "@spree/sdk";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AddressBlock } from "@/components/order/AddressBlock";
import {
  DeclinedPayment,
  FailedPaymentNotice,
} from "@/components/order/FailedPayment";
import { FulfillmentBlock } from "@/components/order/FulfillmentBlock";
import { LineItemCard } from "@/components/order/LineItemCard";
import { OrderPaperwork } from "@/components/order/OrderPaperwork";
import { OrderTotals } from "@/components/order/OrderTotals";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { formatDateTime } from "@/lib/utils/format";
import { toPurchase } from "@/lib/utils/purchase";

interface OrderDetailProps {
  /**
   * What the checkout produced: one order, or — when the basket reached
   * several sellers — the group holding one order per seller.
   */
  order: Order | OrderGroup;
  basePath: string;
  locale: LocaleCode;
}

export async function OrderDetail({
  order,
  basePath,
  locale,
}: OrderDetailProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  // One purchase, however many orders it divided into: the parcels below are
  // every seller's, and the totals are the whole checkout's.
  const purchase = toPurchase(order);

  return (
    <div>
      <Link
        href={`${basePath}/account/orders`}
        className="text-sm text-gray-500 hover:text-gray-700 mb-4 inline-flex items-center gap-1"
      >
        <ChevronLeft className="w-4 h-4" />
        {t("backToOrders")}
      </Link>

      <h1 className="text-2xl font-bold text-gray-900">
        {t("orderTitle", { number: purchase.number })}
      </h1>
      <div className="mt-1 mb-6">
        <p className="text-sm text-gray-500">
          {t("placedOn", {
            date: formatDateTime(purchase.completed_at, locale),
          })}
        </p>
        {purchase.po_number && (
          <p className="text-sm text-gray-500">
            {t("poNumber", { number: purchase.po_number })}
          </p>
        )}
      </div>

      {purchase.failedPayment && (
        <FailedPaymentNotice
          payment={purchase.failedPayment}
          className="mb-4"
        />
      )}

      {/* Walked per seller order: a parcel with no manifest falls back to its
          own seller's items, and a seller order with no parcels yet still
          lists its items rather than vanishing behind another seller's. */}
      {purchase.segments.map((segment) =>
        segment.fulfillments.length > 0 ? (
          segment.fulfillments.map((fulfillment) => {
            const manifestItemIds = new Set(
              fulfillment.items?.map((i) => i.item_id) ?? [],
            );
            const fulfillmentLineItems =
              manifestItemIds.size > 0
                ? segment.items.filter((item) => manifestItemIds.has(item.id))
                : segment.items;

            return (
              <FulfillmentBlock
                key={fulfillment.id}
                fulfillment={fulfillment}
                shipAddress={
                  segment.shipping_address ?? purchase.shipping_address
                }
                basePath={basePath}
                lineItems={fulfillmentLineItems}
              />
            );
          })
        ) : (
          <div
            key={segment.id}
            className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4"
          >
            <div className="divide-y divide-gray-200">
              {segment.items.map((item) => (
                <div key={item.id} className="px-6 py-4">
                  <LineItemCard item={item} basePath={basePath} />
                </div>
              ))}
            </div>
          </div>
        ),
      )}

      {purchase.segments.map((segment) => (
        <Suspense key={`paperwork-${segment.id}`} fallback={null}>
          <OrderPaperwork
            orderId={segment.id}
            orderNumber={purchase.split ? segment.number : undefined}
            companyName={segment.company_name}
            billingAddress={purchase.billing_address}
            forCompany={segment.company_id !== null}
            locale={locale}
          />
        </Suspense>
      ))}

      {purchase.customer_note && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">
            {t("specialInstructions")}
          </h3>
          <p className="text-sm text-gray-900">{purchase.customer_note}</p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-gray-200">
          {purchase.billing_address && (
            <div className="px-6 py-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">
                {t("billingAddress")}
              </h3>
              <AddressBlock address={purchase.billing_address} />
            </div>
          )}
          {(purchase.payments.length > 0 || purchase.failedPayment) && (
            <div className="px-6 py-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">
                {t("paymentInformation")}
              </h3>
              {purchase.payments.map((payment) => (
                <div key={payment.id} className="mb-3 last:mb-0">
                  <PaymentInfo
                    payment={payment}
                    currency={purchase.currency}
                    giftCardTotal={purchase.totals.gift_card_total}
                  />
                  <p className="text-sm text-gray-500 mt-1">
                    {formatMoney(payment.amount, purchase.currency, locale)}
                  </p>
                </div>
              ))}
              {purchase.failedPayment && (
                <DeclinedPayment
                  payment={purchase.failedPayment}
                  currency={purchase.currency}
                />
              )}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <OrderTotals order={purchase.totals} />
      </div>
    </div>
  );
}
