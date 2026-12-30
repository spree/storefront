import type { LocaleCode, Order, OrderGroup } from "@spree/sdk";
import { formatMoney } from "@spree/sdk";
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
import { OrderCustomFields } from "@/components/order/OrderCustomFields";
import { OrderPaperwork } from "@/components/order/OrderPaperwork";
import { OrderTotals } from "@/components/order/OrderTotals";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { ChevronLeft, Truck } from "@/components/ui/icons";
import { planReorder } from "@/lib/quick-order";
import { formatDateTime, getStatusLabel } from "@/lib/utils/format";
import { toPurchase } from "@/lib/utils/purchase";
import {
  AccountInfoBlock,
  AccountMessage,
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
  accountEyebrowClassName,
  accountTextLinkClassName,
} from "./AccountUi";
import { ReorderButton } from "./ReorderButton";

interface OrderDetailProps {
  /**
   * What the checkout produced: one order, or — when the basket reached
   * several sellers — the group holding one order per seller.
   */
  order: Order | OrderGroup;
  basePath: string;
  locale: LocaleCode;
  /** The list the order was opened from; the order history when left out. */
  backHref?: string;
  /** Who the order was bought for and by, when that is not the reader alone. */
  note?: string;
  /**
   * The company an order was placed for by a colleague. Its files are read
   * through the company, and nothing can be added to it.
   */
  companyId?: string;
}

function OrderMetaStat({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="border border-border bg-muted px-4 py-3">
      <p className={accountEyebrowClassName}>{label}</p>
      <p className="mt-2 text-body font-light text-foreground">{value}</p>
    </div>
  );
}

export async function OrderDetail({
  order,
  basePath,
  locale,
  backHref = `${basePath}/account/orders`,
  note,
  companyId,
}: OrderDetailProps) {
  const [t, tc] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "orders" }),
    getTranslations({ locale: locale as Locale, namespace: "common" }),
  ]);
  // One purchase, however many orders it divided into: the parcels below are
  // every seller's, and the totals are the whole checkout's.
  const purchase = toPurchase(order);
  const items = purchase.segments.flatMap((segment) => segment.items);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const fulfillmentCount = purchase.segments.reduce(
    (sum, segment) => sum + segment.fulfillments.length,
    0,
  );
  const amountDue = purchase.totals.amount_due;
  const hasPayments =
    purchase.payments.length > 0 || purchase.failedPayment !== null;
  const hasAmountDue = Number.parseFloat(amountDue ?? "0") > 0;

  return (
    <div className="space-y-6">
      <Link href={backHref} className={accountTextLinkClassName}>
        <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
        {t("backToOrders")}
      </Link>

      {purchase.failedPayment && (
        <FailedPaymentNotice payment={purchase.failedPayment} />
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <AccountSurface className="xl:col-span-3">
          <p className={accountEyebrowClassName}>{t("order")}</p>
          <h1 className="mt-3 text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {t("orderTitle", { number: purchase.number })}
          </h1>
          <p className="mt-3 text-body font-light text-muted-foreground">
            {t("placedOn", {
              date: formatDateTime(purchase.completed_at, locale),
            })}
          </p>
          {note && (
            <p className="text-body font-light break-words text-muted-foreground">
              {note}
            </p>
          )}
          {purchase.po_number && (
            <p className="text-body font-light text-muted-foreground">
              {t("poNumber", { number: purchase.po_number })}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {purchase.failedPayment ? (
              <AccountPill className="border-destructive/35 text-destructive">
                {t("paymentFailed")}
              </AccountPill>
            ) : (
              <AccountPill>
                {getStatusLabel(order.payment_status ?? null, t)}
              </AccountPill>
            )}
            <AccountPill>
              {getStatusLabel(order.fulfillment_status ?? null, t)}
            </AccountPill>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <OrderMetaStat label={t("items")} value={itemCount} />
            <OrderMetaStat label={t("shipments")} value={fulfillmentCount} />
            <OrderMetaStat
              label={tc("amountDue")}
              value={formatMoney(amountDue ?? "0", purchase.currency, locale)}
            />
          </div>

          {purchase.customer_note && (
            <div className="mt-6 border-t border-border pt-6">
              <p className={accountEyebrowClassName}>
                {t("specialInstructions")}
              </p>
              <p className="mt-3 border border-border bg-muted px-4 py-4 text-body font-light whitespace-pre-wrap text-muted-foreground">
                {purchase.customer_note}
              </p>
            </div>
          )}

          {purchase.custom_fields.length > 0 && (
            <div className="mt-6 border-t border-border pt-6">
              <h2 className={accountEyebrowClassName}>
                {tc("additionalInformation")}
              </h2>
              <div className="mt-3">
                <OrderCustomFields fields={purchase.custom_fields} />
              </div>
            </div>
          )}
        </AccountSurface>

        <AccountSurface className="h-fit xl:sticky xl:top-6 xl:col-span-2">
          <AccountSectionHeader title={tc("orderSummary")} />
          <div className="mt-6 border border-border bg-muted px-5 py-5">
            <p className={accountEyebrowClassName}>{tc("total")}</p>
            <p className="mt-2 text-xl leading-none font-normal text-foreground">
              {formatMoney(purchase.totals.total, purchase.currency, locale)}
            </p>
            {hasAmountDue && (
              <p className="mt-3 text-body font-light text-muted-foreground">
                {tc("amountDue")}:{" "}
                {formatMoney(amountDue, purchase.currency, locale)}
              </p>
            )}
          </div>
          <div className="mt-5">
            <OrderTotals order={purchase.totals} />
          </div>
        </AccountSurface>
      </div>

      <AccountSurface>
        <AccountSectionHeader title={t("orderItems")} />
        <ReorderButton {...planReorder(items)} />
        <ul className="mt-6 space-y-4">
          {items.map((item) => (
            <li key={item.id}>
              <LineItemCard item={item} basePath={basePath} />
            </li>
          ))}
        </ul>
      </AccountSurface>

      <div className="grid gap-6 xl:grid-cols-5">
        <AccountSurface
          className={hasPayments ? "xl:col-span-3" : "xl:col-span-5"}
        >
          <AccountSectionHeader title={t("shipment")} />
          <div className="mt-6 space-y-4">
            {fulfillmentCount > 0 ? (
              purchase.segments.flatMap((segment) =>
                segment.fulfillments.map((fulfillment) => {
                  // A parcel with no manifest carries its own seller's items.
                  const manifest = fulfillment.items ?? [];
                  const itemQuantity =
                    manifest.length > 0
                      ? manifest.reduce((sum, line) => sum + line.quantity, 0)
                      : segment.items.reduce(
                          (sum, item) => sum + item.quantity,
                          0,
                        );
                  const segmentAddress = segment.shipping_address;
                  return (
                    <FulfillmentBlock
                      key={fulfillment.id}
                      fulfillment={fulfillment}
                      currency={purchase.currency}
                      itemQuantity={itemQuantity}
                      shipAddress={
                        segmentAddress &&
                        segmentAddress.id !== purchase.shipping_address?.id
                          ? segmentAddress
                          : null
                      }
                    />
                  );
                }),
              )
            ) : (
              <AccountMessage>
                <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{t("noShipmentsYet")}</p>
              </AccountMessage>
            )}
          </div>
        </AccountSurface>

        {hasPayments && (
          <AccountSurface className="xl:col-span-2">
            <AccountSectionHeader title={t("paymentInformation")} />
            <div className="mt-6 space-y-4">
              {purchase.payments.map((payment) => (
                <div
                  key={payment.id}
                  className="border border-border p-4 sm:p-5"
                >
                  <PaymentInfo
                    payment={payment}
                    currency={purchase.currency}
                    giftCardTotal={purchase.totals.gift_card_total}
                    hideBalance={companyId !== undefined}
                  />
                  <div className="mt-4">
                    <AccountInfoBlock
                      label={tc("total")}
                      value={formatMoney(
                        payment.amount,
                        purchase.currency,
                        locale,
                      )}
                    />
                  </div>
                </div>
              ))}
              {purchase.failedPayment && (
                <div className="border border-destructive/35 p-4 sm:p-5">
                  <DeclinedPayment
                    payment={purchase.failedPayment}
                    currency={purchase.currency}
                    hideBalance={companyId !== undefined}
                  />
                </div>
              )}
            </div>
          </AccountSurface>
        )}
      </div>

      {(purchase.shipping_address || purchase.billing_address) && (
        <div className="grid gap-6 xl:grid-cols-2">
          {purchase.shipping_address && (
            <AccountSurface>
              <AccountSectionHeader title={t("deliveryAddress")} />
              <div className="mt-6">
                <AddressBlock address={purchase.shipping_address} />
              </div>
            </AccountSurface>
          )}
          {purchase.billing_address && (
            <AccountSurface>
              <AccountSectionHeader title={t("billingAddress")} />
              <div className="mt-6">
                <AddressBlock address={purchase.billing_address} />
              </div>
            </AccountSurface>
          )}
        </div>
      )}

      {purchase.segments.map((segment) => (
        <Suspense key={`paperwork-${segment.id}`} fallback={null}>
          <OrderPaperwork
            orderId={segment.id}
            companyId={companyId}
            orderNumber={purchase.split ? segment.number : undefined}
            companyName={segment.company_name}
            billingAddress={purchase.billing_address}
            forCompany={segment.company_id !== null}
            locale={locale}
          />
        </Suspense>
      ))}
    </div>
  );
}
