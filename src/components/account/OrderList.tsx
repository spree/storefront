import type { LocaleCode, Order, OrderGroup } from "@spree/sdk";
import { formatMoney } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { formatDate, getStatusLabel } from "@/lib/utils/format";
import { toPurchase } from "@/lib/utils/purchase";
import {
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
  accountEyebrowClassName,
  accountTextLinkClassName,
} from "./AccountUi";

interface OrderListProps {
  /**
   * One row per checkout. A basket that reached several sellers divided into
   * one order per seller, but the customer made a single purchase — so that
   * row is the group, and every column below reads the same off either shape.
   */
  orders: Array<Order | OrderGroup>;
  basePath: string;
  locale: LocaleCode;
  /** The list's heading; the customer's own order history when left out. */
  title?: string;
  description?: string;
  /** An order's page; the customer's own order page when left out. */
  orderHref?: (order: Order | OrderGroup) => string;
  /** A line under the date, such as who placed the order. */
  orderNote?: (order: Order | OrderGroup) => string | null;
}

export async function OrderList({
  orders,
  basePath,
  locale,
  title,
  description,
  orderHref = (order) => `${basePath}/account/orders/${order.id}`,
  orderNote,
}: OrderListProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const ta = await getTranslations({
    locale: locale as Locale,
    namespace: "account",
  });

  return (
    <AccountSurface>
      <AccountSectionHeader
        as="h1"
        title={title ?? t("orderHistory")}
        description={description ?? ta("orderHistoryDescription")}
      />
      <ul className="mt-6">
        {orders.map((order) => {
          const href = orderHref(order);
          const note = orderNote?.(order);
          const failedPayment = toPurchase(order).failedPayment;

          return (
            <li
              key={order.id}
              className="border-b border-border py-6 first:pt-0 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className={accountEyebrowClassName}>{t("order")}</p>
                    <h2 className="text-body font-light text-foreground">
                      <Link
                        href={href}
                        className="transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        #{order.number}
                      </Link>
                    </h2>
                  </div>
                  <p className="mt-2 text-body font-light text-muted-foreground">
                    {formatDate(order.completed_at, "-", locale)}
                  </p>
                  {note && (
                    <p className="text-body font-light break-words text-muted-foreground">
                      {note}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {failedPayment ? (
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
                </div>

                <div className="flex flex-col items-start gap-3 lg:items-end">
                  <p className="text-body font-light text-foreground">
                    {formatMoney(order.total, order.currency, locale)}
                  </p>
                  <Link
                    href={href}
                    className={accountTextLinkClassName}
                    aria-label={`${t("view")} #${order.number}`}
                  >
                    {t("view")}
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </AccountSurface>
  );
}
