import type { Cart, Order, OrderGroup } from "@spree/sdk";
import { summaryLines } from "@spree/storefront/purchase";
import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";

type OrderLike = Cart | Order | OrderGroup;

interface OrderTotalsProps {
  order: OrderLike;
}

export function OrderTotals({ order }: OrderTotalsProps) {
  const t = useTranslations("common");
  const formatMoney = useFormatMoney();
  const { manualDiscounts, fees } = summaryLines(order);

  return (
    <div className="space-y-3 text-body font-light">
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">{t("subtotal")}</span>
        <span className="text-foreground">
          {formatMoney(order.item_total, order.currency)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">{t("shipping")}</span>
        <span className="text-foreground">
          {formatMoney(order.delivery_total, order.currency)}
        </span>
      </div>

      {order.discount_total &&
        Number.parseFloat(order.discount_total) !== 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">{t("discount")}</span>
            <span className="text-foreground">
              {formatMoney(order.discount_total, order.currency)}
            </span>
          </div>
        )}

      {manualDiscounts.map((line) => (
        <div
          key={`discount-${line.label}`}
          className="flex items-center justify-between gap-4"
        >
          <span className="text-muted-foreground">{line.label}</span>
          <span className="text-foreground">
            {formatMoney(line.amount, order.currency)}
          </span>
        </div>
      ))}

      {fees.map((line) => (
        <div
          key={`fee-${line.label}`}
          className="flex items-center justify-between gap-4"
        >
          <span className="text-muted-foreground">{line.label}</span>
          <span className="text-foreground">
            {formatMoney(line.amount, order.currency)}
          </span>
        </div>
      ))}

      {Number.parseFloat(order.tax_total ?? "0") > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{t("tax")}</span>
          <span className="text-foreground">
            {formatMoney(order.tax_total, order.currency)}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
        <span className="font-normal text-foreground">{t("total")}</span>
        <span className="font-normal text-foreground">
          {formatMoney(order.total, order.currency)}
        </span>
      </div>

      {/* Store credit excludes what a gift card paid, so both rows can show. */}
      {Number.parseFloat(order.gift_card_total ?? "0") > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{t("giftCard")}</span>
          <span className="text-foreground">
            -{formatMoney(order.gift_card_total, order.currency)}
          </span>
        </div>
      )}
      {Number.parseFloat(order.store_credit_total ?? "0") > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted-foreground">{t("storeCredit")}</span>
          <span className="text-foreground">
            -{formatMoney(order.store_credit_total, order.currency)}
          </span>
        </div>
      )}

      {Number.parseFloat(order.amount_due ?? "0") > 0 &&
        order.amount_due !== order.total && (
          <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
            <span className="font-normal text-foreground">
              {t("amountDue")}
            </span>
            <span className="font-normal text-foreground">
              {formatMoney(order.amount_due, order.currency)}
            </span>
          </div>
        )}
    </div>
  );
}
