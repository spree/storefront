"use client";

import type { LineItem } from "@spree/sdk";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { CartOrderSummary } from "@/components/cart/CartOrderSummary";
import { CartPageLineItem } from "@/components/cart/CartPageLineItem";
import { IntentLink } from "@/components/navigation/IntentLink";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import { track } from "@/lib/analytics";
import { quantityInCart } from "@/lib/quantity-rules";
import { extractBasePath } from "@/lib/utils/path";

export function CartPageContent({
  buyingFor,
}: {
  /** Who the cart is for, above its items; empty for most shoppers. */
  buyingFor: ReactNode;
}) {
  const {
    cart,
    quantityRules,
    loading,
    updating,
    itemCount,
    updateItem,
    removeItem,
  } = useCart();
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const viewCartFiredRef = useRef(false);
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const tp = useTranslations("policies");

  // Track cart_viewed when cart loads with items
  useEffect(() => {
    if (
      !loading &&
      cart &&
      cart.total_quantity > 0 &&
      !viewCartFiredRef.current
    ) {
      track({ type: "cart_viewed", cart });
      viewCartFiredRef.current = true;
    }
  }, [cart, loading]);

  const handleRemove = async (item: LineItem) => {
    await removeItem(item.id);
    if (cart) {
      track({
        type: "product_removed_from_cart",
        lineItem: item,
        currency: cart.currency,
      });
    }
  };

  if (loading) {
    return (
      <section className="w-full px-5 py-14 md:px-8">
        <p className="text-body font-light text-muted-foreground">
          {t("loadingCart")}
        </p>
      </section>
    );
  }

  if (!cart?.items || cart.items.length === 0) {
    return (
      <section className="w-full px-5 py-10 md:px-8 lg:py-14">
        <div className="mx-auto max-w-3xl border-y border-border py-16 text-center sm:py-24">
          <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {t("emptyCart")}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-body font-light text-muted-foreground">
            {t("emptyCartDescription")}
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button className="min-w-56 px-8" asChild>
              <IntentLink href={`${basePath}/products`}>
                {tc("continueShopping")}
              </IntentLink>
            </Button>
            <IntentLink
              href={`${basePath}/policies/shipping-policy`}
              className="text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {tp("shippingPolicy")}
            </IntentLink>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-5 py-8 md:px-8 lg:py-12">
      <div className="space-y-6 lg:space-y-8">
        <header className="space-y-4">
          <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {t("shoppingCart")}
            <span className="ml-3 inline-block font-light text-muted-foreground">
              {t("itemCount", { count: itemCount })}
            </span>
          </h1>
          <p className="max-w-2xl text-body font-light text-muted-foreground">
            {t("shippingNote")}
          </p>
        </header>

        {buyingFor}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <section>
            <ul>
              {cart.items.map((item) => (
                <CartPageLineItem
                  key={item.id}
                  cart={cart}
                  item={item}
                  basePath={basePath}
                  disabled={updating}
                  quantityRule={quantityRules[item.variant_id]}
                  alreadyInCart={quantityInCart(
                    cart.items,
                    item.variant_id,
                    item.id,
                  )}
                  onQuantityChange={(quantity) => updateItem(item.id, quantity)}
                  onRemove={() => handleRemove(item)}
                />
              ))}
            </ul>
          </section>
          <CartOrderSummary cart={cart} basePath={basePath} />
        </div>
      </div>
    </section>
  );
}
