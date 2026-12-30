"use client";

import type { Cart, LineItem } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { CartLineItemOptions } from "@/components/cart/CartLineItemOptions";
import { CartLineProblems } from "@/components/cart/CartLineProblems";
import { CartPrice } from "@/components/cart/CartPrice";
import { CartQuantitySelector } from "@/components/cart/CartQuantitySelector";
import { LineItemGiftCardDetails } from "@/components/gift-cards/LineItemGiftCardDetails";
import { IntentLink } from "@/components/navigation/IntentLink";
import { ProductImage } from "@/components/ui/product-image";
import type { QuantityRule } from "@/lib/quantity-rules";

type CartPageLineItemProps = {
  cart: Cart;
  item: LineItem;
  basePath: string;
  disabled: boolean;
  quantityRule?: QuantityRule;
  /** Units of the same variant on the cart's other lines. */
  alreadyInCart: number;
  onQuantityChange: (quantity: number) => Promise<boolean>;
  onRemove: () => void;
};

/** The unit compare-at price, from the line's compare-at amount. */
function unitCompareAt(item: LineItem): string | null {
  if (item.compare_at_amount == null || item.quantity <= 0) return null;
  return String(Number.parseFloat(item.compare_at_amount) / item.quantity);
}

export function CartPageLineItem({
  cart,
  item,
  basePath,
  disabled,
  quantityRule,
  alreadyInCart,
  onQuantityChange,
  onRemove,
}: CartPageLineItemProps) {
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const productHref = `${basePath}/products/${item.slug}`;

  return (
    <li className="border-t border-border first:border-t-0">
      <div className="flex items-stretch gap-5 py-8 lg:gap-6">
        {/* The name link below carries the accessible name; this one repeats
            it for pointer users only. */}
        <IntentLink
          href={productHref}
          tabIndex={-1}
          aria-hidden="true"
          className="group relative block aspect-product w-32 shrink-0 overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:w-36"
        >
          <ProductImage
            src={item.thumbnail_url}
            alt={item.name}
            fill
            className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
            sizes="(min-width: 640px) 144px, 128px"
          />
        </IntentLink>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="grid grid-cols-[minmax(0,1fr)_max-content] items-start gap-x-4">
            <div className="max-w-xl min-w-0">
              <h3 className="text-body font-light">
                <IntentLink
                  href={productHref}
                  className="block text-body font-light text-foreground transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {item.name}
                </IntentLink>
              </h3>
              <CartLineItemOptions
                item={item}
                className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-light leading-5 text-muted-foreground"
                optionClassName="inline-flex items-center gap-x-2"
              />
              <LineItemGiftCardDetails item={item} />
              <div className="mt-3">
                <CartPrice
                  amount={item.price}
                  compareAtAmount={unitCompareAt(item)}
                  currency={item.currency}
                  unitPrice
                  variant="listing"
                />
              </div>
            </div>

            {/* Spree sends no amounts to a buyer it hides prices from. */}
            {item.total != null && (
              <div className="shrink-0 self-start text-right">
                <p className="text-sm font-light text-muted-foreground">
                  {tc("total")}
                </p>
                <div className="mt-2 flex justify-end">
                  <CartPrice
                    amount={item.total}
                    compareAtAmount={item.compare_at_amount}
                    currency={item.currency}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="mt-auto flex flex-wrap items-end gap-x-5 gap-y-4 pt-6">
            <CartQuantitySelector
              quantity={item.quantity}
              onQuantityChange={onQuantityChange}
              disabled={disabled}
              rule={quantityRule}
              alreadyInCart={alreadyInCart}
            />
            <button
              type="button"
              aria-label={t("removeItemLabel", { name: item.name })}
              className="text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={disabled}
              onClick={onRemove}
            >
              {tc("remove")}
            </button>
            <CartLineProblems
              cart={cart}
              lineItemId={item.id}
              ruleShown={quantityRule !== undefined}
            />
          </div>
        </div>
      </div>
    </li>
  );
}
