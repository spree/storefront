"use client";

import type { Cart } from "@spree/sdk";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { HiddenPricePrompt } from "@/components/products/HiddenPricePrompt";
import { ProductImage } from "@/components/ui/product-image";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { extractBasePath } from "@/lib/utils/path";
import { lineItemAmount } from "@/lib/utils/price";
import { summaryLines } from "@/lib/utils/purchase";

interface SummaryProps {
  cart: Cart;
  /** The discount code form, shown between the line items and the totals. */
  codeForm?: ReactNode;
}

function SummaryRow({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-body font-light">
      <span className="text-muted-foreground">{label}</span>
      <div className="text-right text-foreground">{children}</div>
    </div>
  );
}

export function Summary({ cart, codeForm }: SummaryProps) {
  const tc = useTranslations("common");
  const t = useTranslations("checkout");
  const formatMoney = useFormatMoney();
  const basePath = extractBasePath(usePathname());
  const items = cart.items || [];
  const hasShipping = (cart.fulfillments?.length ?? 0) > 0;
  const { fees } = summaryLines(cart);
  const giftCardTotal = parseFloat(cart.gift_card_total ?? "0");
  const storeCreditTotal = parseFloat(cart.store_credit_total ?? "0");
  const showAmountDue =
    !!cart.amount_due &&
    cart.amount_due !== cart.total &&
    parseFloat(cart.amount_due) > 0;

  return (
    <div className="space-y-8">
      <ul className="space-y-5">
        {items.map((item) => {
          const productHref = `${basePath}/products/${item.slug}`;
          return (
            <li key={item.id} className="flex items-start gap-4">
              {/* The name link below carries the accessible name; this one
                  repeats it for pointer users only. */}
              <Link
                href={productHref}
                tabIndex={-1}
                aria-hidden="true"
                className="relative h-[4.875rem] w-16 shrink-0 bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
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
                <span className="absolute -top-2 -right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground px-1 text-xs leading-none font-normal text-background">
                  {item.quantity}
                </span>
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  href={productHref}
                  className="block text-body font-light text-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {item.name}
                </Link>
                {item.options_text && (
                  <p className="mt-1 text-sm font-light text-muted-foreground">
                    {item.options_text}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-end gap-0.5 pt-0.5 text-right text-body font-light text-foreground">
                <span>{formatMoney(lineItemAmount(item), item.currency)}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="space-y-3 pt-6">
        {codeForm}

        {cart.pricing_access ? (
          <div className="pt-5">
            <HiddenPricePrompt access={cart.pricing_access} />
          </div>
        ) : (
          <div className="space-y-3 pt-5">
            <SummaryRow label={tc("subtotal")}>
              {formatMoney(cart.item_total, cart.currency)}
            </SummaryRow>

            <SummaryRow label={tc("shipping")}>
              {hasShipping ? (
                formatMoney(cart.delivery_total, cart.currency)
              ) : (
                <span className="text-muted-foreground">
                  {t("enterShippingAddress")}
                </span>
              )}
            </SummaryRow>

            {fees.map((line) => (
              <SummaryRow key={`fee-${line.label}`} label={line.label}>
                {formatMoney(line.amount, cart.currency)}
              </SummaryRow>
            ))}

            {cart.discount_total && parseFloat(cart.discount_total) !== 0 && (
              <SummaryRow label={tc("discount")}>
                <span className="text-green-700">
                  {formatMoney(cart.discount_total, cart.currency)}
                </span>
              </SummaryRow>
            )}

            {parseFloat(cart.tax_total ?? "0") > 0 && (
              <SummaryRow label={tc("tax")}>
                {formatMoney(cart.tax_total, cart.currency)}
              </SummaryRow>
            )}

            <div className="pt-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body font-normal text-foreground">
                  {tc("total")}
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-[0.8125rem] text-muted-foreground uppercase">
                    {cart.currency}
                  </span>
                  <span className="text-xl leading-none font-normal text-foreground">
                    {formatMoney(cart.total, cart.currency)}
                  </span>
                </div>
              </div>

              {/* Below the total, reducing the amount due. Store credit
                excludes what a gift card paid, so both rows can show. */}
              {(giftCardTotal > 0 || storeCreditTotal > 0 || showAmountDue) && (
                <div className="mt-3 space-y-3">
                  {giftCardTotal > 0 && (
                    <SummaryRow label={tc("giftCard")}>
                      <span className="text-green-700">
                        -{formatMoney(cart.gift_card_total, cart.currency)}
                      </span>
                    </SummaryRow>
                  )}
                  {storeCreditTotal > 0 && (
                    <SummaryRow label={tc("storeCredit")}>
                      <span className="text-green-700">
                        -{formatMoney(cart.store_credit_total, cart.currency)}
                      </span>
                    </SummaryRow>
                  )}
                  {/* Amount due — only shown when gift card or store credit is
                    applied */}
                  {showAmountDue && (
                    <SummaryRow label={tc("amountDue")}>
                      {formatMoney(cart.amount_due, cart.currency)}
                    </SummaryRow>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
