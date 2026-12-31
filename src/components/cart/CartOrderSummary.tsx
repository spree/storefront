"use client";

import type { Cart } from "@spree/sdk";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { OrderMinimumNotice } from "@/components/cart/OrderMinimumNotice";
import { ExpressCheckoutButton } from "@/components/checkout/ExpressCheckoutButton";
import { IntentLink } from "@/components/navigation/IntentLink";
import { HiddenPriceNotice } from "@/components/products/HiddenPriceNotice";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";

const LINK_CLASS =
  "underline decoration-1 underline-offset-4 transition hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function isPositive(amount: string | null | undefined): boolean {
  return Number.parseFloat(amount ?? "0") > 0;
}

export function CartOrderSummary({
  cart,
  basePath,
}: {
  cart: Cart;
  basePath: string;
}) {
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const tp = useTranslations("policies");
  const formatMoney = useFormatMoney();
  const { refreshCart } = useCart();
  const [expressProcessing, setExpressProcessing] = useState(false);
  const hasDiscount =
    cart.discount_total != null && Number.parseFloat(cart.discount_total) < 0;
  const showAmountDue =
    cart.amount_due != null &&
    cart.amount_due !== cart.total &&
    isPositive(cart.amount_due);

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <section className="rounded-none border border-border bg-background p-6 sm:p-8">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {tc("orderSummary")}
        </h2>

        {cart.pricing_access ? (
          <HiddenPriceNotice access={cart.pricing_access} className="mt-6" />
        ) : (
          <>
            <dl className="mt-6 space-y-3 text-body font-light text-muted-foreground">
              <div className="flex items-center justify-between gap-4">
                <dt>{tc("subtotal")}</dt>
                <dd className="text-foreground">
                  {formatMoney(cart.item_total, cart.currency)}
                </dd>
              </div>
              {hasDiscount && (
                <div className="flex items-center justify-between gap-4 text-foreground">
                  <dt>{tc("discount")}</dt>
                  <dd>{formatMoney(cart.discount_total, cart.currency)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <dt>{tc("shipping")}</dt>
                <dd className="text-right">
                  {isPositive(cart.delivery_total)
                    ? formatMoney(cart.delivery_total, cart.currency)
                    : t("shippingCalculatedAtCheckout")}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt>{tc("tax")}</dt>
                <dd className="text-right">
                  {isPositive(cart.tax_total)
                    ? formatMoney(cart.tax_total, cart.currency)
                    : t("shippingCalculatedAtCheckout")}
                </dd>
              </div>
            </dl>

            <dl className="mt-6 space-y-3 border-t border-border pt-5">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-body font-normal text-foreground">
                  {tc("total")}
                </dt>
                <dd className="text-body font-normal text-foreground">
                  {formatMoney(cart.total, cart.currency)}
                </dd>
              </div>
              {isPositive(cart.gift_card_total) && (
                <div className="flex items-center justify-between gap-4 text-body font-light text-foreground">
                  <dt>{t("giftCard")}</dt>
                  <dd>-{formatMoney(cart.gift_card_total, cart.currency)}</dd>
                </div>
              )}
              {isPositive(cart.store_credit_total) && (
                <div className="flex items-center justify-between gap-4 text-body font-light text-foreground">
                  <dt>{t("storeCredit")}</dt>
                  <dd>
                    -{formatMoney(cart.store_credit_total, cart.currency)}
                  </dd>
                </div>
              )}
              {showAmountDue && (
                <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
                  <dt className="text-body font-normal text-foreground">
                    {t("amountDue")}
                  </dt>
                  <dd className="text-body font-normal text-foreground">
                    {formatMoney(cart.amount_due, cart.currency)}
                  </dd>
                </div>
              )}
            </dl>
          </>
        )}

        <OrderMinimumNotice cart={cart} className="mt-6" />

        {isPositive(cart.total) && (
          <div className="mt-7">
            <ExpressCheckoutButton
              cart={cart}
              basePath={basePath}
              onComplete={() => {}}
              onProcessingChange={setExpressProcessing}
              onCartChange={(changed) => void refreshCart(changed)}
            />
          </div>
        )}
        {!expressProcessing && (
          <>
            <Button
              className="mt-7 w-full"
              variant={cart.pricing_access ? "secondary" : "default"}
              asChild
            >
              <Link href={`${basePath}/checkout/${cart.id}`}>
                {t("proceedToCheckout")}
              </Link>
            </Button>
            <IntentLink
              href={`${basePath}/products`}
              className="mt-3 inline-flex w-full justify-center text-center text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {tc("continueShopping")}
            </IntentLink>
          </>
        )}

        <div className="mt-7 border-t border-border pt-5">
          <p className="text-sm font-light text-muted-foreground">
            {t("shippingNote")}
          </p>
          <div className="mt-4 grid gap-3 text-sm font-light text-foreground sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <IntentLink
              href={`${basePath}/policies/shipping-policy`}
              className={LINK_CLASS}
            >
              {tp("shippingPolicy")}
            </IntentLink>
            <IntentLink
              href={`${basePath}/policies/returns-policy`}
              className={LINK_CLASS}
            >
              {tp("returnsPolicy")}
            </IntentLink>
          </div>
        </div>
      </section>
    </aside>
  );
}
