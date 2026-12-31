"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CartLineItemOptions } from "@/components/cart/CartLineItemOptions";
import { CartLineProblems } from "@/components/cart/CartLineProblems";
import { CartPrice } from "@/components/cart/CartPrice";
import { CartQuantitySelector } from "@/components/cart/CartQuantitySelector";
import { OrderMinimumNotice } from "@/components/cart/OrderMinimumNotice";
import { ExpressCheckoutButton } from "@/components/checkout/ExpressCheckoutButton";
import { LineItemGiftCardDetails } from "@/components/gift-cards/LineItemGiftCardDetails";
import { IntentLink } from "@/components/navigation/IntentLink";
import { HiddenPriceNotice } from "@/components/products/HiddenPriceNotice";
import { Button } from "@/components/ui/button";
import { ArrowRight, LockKeyhole, X } from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCart } from "@/contexts/CartContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";
import { track } from "@/lib/analytics";
import { quantityInCart } from "@/lib/quantity-rules";
import { extractBasePath } from "@/lib/utils/path";

const TOTAL_ROW_CLASS =
  "flex items-center justify-between gap-4 text-body font-light text-muted-foreground max-lg:landscape:gap-2 max-lg:landscape:leading-4";

/** The drawer itself. Rendered through `CartDrawer`, which loads it. */
export function CartDrawerSheet() {
  const {
    cart,
    quantityRules,
    loading,
    updating,
    isOpen,
    closeCart,
    markCartShown,
    updateItem,
    removeItem,
    itemCount,
    refreshCart,
  } = useCart();
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const formatMoney = useFormatMoney();
  const [expressProcessing, setExpressProcessing] = useState(false);
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const sheetOpen = useOpenOnceMounted(isOpen);
  const viewCartFiredRef = useRef(false);
  const prevPathnameRef = useRef(pathname);

  // `CartDrawer` closes the drawer when navigating.
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      setExpressProcessing(false);
    }
  }, [pathname]);

  // `cart` changes when an item is added while the drawer is open.
  useEffect(() => {
    if (sheetOpen && cart) markCartShown();
  }, [sheetOpen, cart, markCartShown]);

  // Track cart_viewed when drawer opens with items (fire once per open)
  useEffect(() => {
    if (
      isOpen &&
      cart &&
      cart.total_quantity > 0 &&
      !viewCartFiredRef.current
    ) {
      track({ type: "cart_viewed", cart });
      viewCartFiredRef.current = true;
    }
    if (!isOpen) {
      viewCartFiredRef.current = false;
    }
  }, [isOpen, cart]);

  const lineItems = cart?.items || [];
  const isEmpty = lineItems.length === 0;
  const hasDiscount =
    cart?.discount_total != null && parseFloat(cart.discount_total) < 0;

  return (
    <Sheet
      open={sheetOpen}
      onOpenChange={(open) => {
        if (!open) {
          closeCart();
          setExpressProcessing(false);
        }
      }}
    >
      <SheetContent
        side="right"
        className="gap-0 overflow-hidden rounded-none bg-background p-0 text-body font-light text-foreground shadow-none outline-none data-[side=right]:w-full data-[side=right]:max-w-lg data-[side=right]:border-l-0 data-[side=right]:sm:max-w-lg max-lg:landscape:min-h-0"
        overlayClassName="bg-black/45"
        showCloseButton={false}
        aria-describedby={undefined}
        // An Escape that cancels a typed quantity must not close the cart.
        onEscapeKeyDown={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[data-quantity-editing]")
          ) {
            event.preventDefault();
          }
        }}
      >
        <SheetHeader className="relative block shrink-0 gap-0 border-b-0 p-0">
          <div className="flex min-h-16 items-center gap-3 border-b border-border px-4 sm:min-h-20 sm:gap-3.5 sm:px-5 max-lg:landscape:min-h-12 max-lg:landscape:gap-2 max-lg:landscape:px-3">
            <SheetTitle className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 sm:gap-x-3">
              <span className="text-2xl leading-none font-light tracking-tight text-foreground max-lg:landscape:text-xl">
                {t("cart")}
              </span>
              {!loading && (
                <span className="text-2xl leading-none font-light tracking-tight text-muted-foreground max-lg:landscape:text-xl">
                  {t("itemCount", { count: itemCount })}
                </span>
              )}
            </SheetTitle>
            <SheetClose
              aria-label={t("closeCart")}
              className="relative ml-auto h-fit w-fit shrink-0 cursor-pointer p-0 text-foreground transition-colors before:absolute before:top-1/2 before:left-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <X
                aria-hidden="true"
                className="pointer-events-none block size-5 shrink-0"
              />
            </SheetClose>
          </div>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {loading ? (
              <p className="px-5 py-6 text-body font-light text-muted-foreground">
                {t("loadingCart")}
              </p>
            ) : isEmpty ? (
              <div className="flex min-h-full flex-col items-center justify-center px-5 py-16 text-center">
                <h2 className="mt-7 text-2xl font-light tracking-tight text-foreground">
                  {t("emptyCart")}
                </h2>
                <p className="mt-4 max-w-md text-body font-light text-muted-foreground">
                  {t("emptyCartDescription")}
                </p>
                <Button className="mt-8 px-8" asChild>
                  <IntentLink href={`${basePath}/products`} onClick={closeCart}>
                    {tc("continueShopping")}
                  </IntentLink>
                </Button>
              </div>
            ) : (
              <ul>
                {lineItems.map((item) => {
                  const productHref = `${basePath}/products/${item.slug}`;
                  return (
                    <li
                      key={item.id}
                      className="px-4 sm:px-5 max-lg:landscape:px-3"
                    >
                      <div className="flex items-stretch gap-3 border-b border-border py-4 last:border-b-0 sm:gap-4 sm:py-6 max-lg:landscape:gap-2 max-lg:landscape:py-3">
                        {/* The name link below carries the accessible name;
                            this one repeats it for pointer users only. */}
                        <IntentLink
                          href={productHref}
                          onClick={closeCart}
                          tabIndex={-1}
                          aria-hidden="true"
                          className="relative block aspect-product w-20 shrink-0 overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:w-32 max-lg:landscape:w-16"
                        >
                          <ProductImage
                            src={item.thumbnail_url}
                            alt={item.name}
                            fill
                            className="h-full w-full object-cover"
                            sizes="(min-width: 640px) 128px, 80px"
                          />
                        </IntentLink>

                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="grid grid-cols-[minmax(0,1fr)_max-content] items-start gap-x-2 sm:gap-x-4">
                            <div className="min-w-0">
                              <IntentLink
                                href={productHref}
                                onClick={closeCart}
                                className="block text-body font-light text-foreground transition hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:leading-5 max-lg:landscape:leading-4"
                              >
                                {item.name}
                              </IntentLink>
                              <CartLineItemOptions
                                item={item}
                                className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-light leading-5 text-muted-foreground sm:mt-1 sm:gap-x-2.5 sm:gap-y-1 sm:leading-5 max-lg:landscape:mt-0.5 max-lg:landscape:gap-x-2 max-lg:landscape:gap-y-0.5 max-lg:landscape:leading-4"
                                optionClassName="inline-flex items-center gap-x-2 sm:gap-x-3 max-lg:landscape:gap-x-2"
                              />
                              <LineItemGiftCardDetails item={item} />
                            </div>

                            <div className="flex shrink-0 items-start text-right">
                              <CartPrice
                                amount={item.total}
                                compareAtAmount={item.compare_at_amount}
                                currency={item.currency}
                                variant="detail"
                                className="text-body font-light"
                              />
                            </div>
                          </div>

                          <div className="mt-auto flex flex-wrap items-end gap-x-3 gap-y-2 pt-3 sm:gap-x-5 sm:gap-y-4 sm:pt-6 max-lg:landscape:gap-x-2 max-lg:landscape:gap-y-2 max-lg:landscape:pt-2">
                            <CartQuantitySelector
                              size="drawer"
                              quantity={item.quantity}
                              onQuantityChange={(quantity) =>
                                updateItem(item.id, quantity)
                              }
                              disabled={updating}
                              rule={quantityRules[item.variant_id]}
                              alreadyInCart={quantityInCart(
                                lineItems,
                                item.variant_id,
                                item.id,
                              )}
                            />
                            <button
                              type="button"
                              aria-label={t("removeItemLabel", {
                                name: item.name,
                              })}
                              className="pb-0.5 text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 sm:pb-1"
                              disabled={updating}
                              onClick={async () => {
                                await removeItem(item.id);
                                if (cart) {
                                  track({
                                    type: "product_removed_from_cart",
                                    lineItem: item,
                                    currency: cart.currency,
                                  });
                                }
                              }}
                            >
                              {tc("remove")}
                            </button>
                            {cart && (
                              <CartLineProblems
                                cart={cart}
                                lineItemId={item.id}
                                ruleShown={item.variant_id in quantityRules}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {!isEmpty && !loading && cart && (
            <div className="shrink-0 border-t border-border bg-background max-lg:landscape:min-h-0 max-lg:landscape:max-h-[50dvh] max-lg:landscape:overflow-y-auto max-lg:landscape:overscroll-contain">
              <div className="space-y-2 px-4 pt-3 pb-3 sm:px-5 sm:pt-5 sm:pb-5 max-lg:landscape:space-y-1.5 max-lg:landscape:px-3 max-lg:landscape:pt-2 max-lg:landscape:pb-2">
                {cart.pricing_access && (
                  <HiddenPriceNotice
                    access={cart.pricing_access}
                    onNavigate={closeCart}
                  />
                )}
                {!expressProcessing && !cart.pricing_access && (
                  <>
                    <div className={TOTAL_ROW_CLASS}>
                      <span>{tc("subtotal")}</span>
                      <span className="text-foreground">
                        {formatMoney(cart.item_total, cart.currency)}
                      </span>
                    </div>
                    {hasDiscount && (
                      <div className={TOTAL_ROW_CLASS}>
                        <span>{tc("discount")}</span>
                        <span className="text-foreground">
                          {formatMoney(cart.discount_total, cart.currency)}
                        </span>
                      </div>
                    )}
                    <div className={TOTAL_ROW_CLASS}>
                      <span>{tc("shipping")}</span>
                      <span className="text-foreground">
                        {t("shippingCalculatedAtCheckout")}
                      </span>
                    </div>
                    <div className="border-t border-border pt-3 sm:pt-5 max-lg:landscape:pt-2">
                      <div className="flex items-center justify-between gap-4 text-body font-normal text-foreground max-lg:landscape:gap-2">
                        <span>{tc("total")}</span>
                        <span>{formatMoney(cart.total, cart.currency)}</span>
                      </div>
                    </div>
                  </>
                )}

                {!expressProcessing && (
                  <OrderMinimumNotice
                    cart={cart}
                    className="mt-3 sm:mt-5 max-lg:landscape:mt-2 max-lg:landscape:py-2"
                  />
                )}

                {/* Express Checkout — must stay mounted during processing */}
                {parseFloat(cart.total ?? "0") > 0 && (
                  <div className="pt-3 sm:pt-5 max-lg:landscape:pt-2">
                    <ExpressCheckoutButton
                      cart={cart}
                      basePath={basePath}
                      onComplete={async () => {
                        await refreshCart();
                        closeCart();
                      }}
                      onProcessingChange={setExpressProcessing}
                      onCartChange={(changed) => void refreshCart(changed)}
                    />
                  </div>
                )}

                {!expressProcessing && (
                  <>
                    <Button
                      className="mt-3 w-full sm:mt-5 max-lg:landscape:mt-2 max-lg:landscape:h-11"
                      variant={cart.pricing_access ? "secondary" : "default"}
                      asChild
                    >
                      <Link
                        href={`${basePath}/checkout/${cart.id}`}
                        onClick={closeCart}
                      >
                        <span>{t("checkout")}</span>
                        <ArrowRight aria-hidden="true" className="size-5" />
                      </Link>
                    </Button>
                    <Link
                      href={`${basePath}/cart`}
                      onClick={closeCart}
                      className="mt-3 inline-flex w-full justify-center text-center text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-lg:landscape:mt-2"
                    >
                      {t("viewCart")}
                    </Link>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-border px-4 py-3 text-sm font-light leading-5 text-muted-foreground sm:gap-2 sm:px-5 sm:pt-5 sm:pb-5 max-lg:landscape:gap-x-3 max-lg:landscape:gap-y-1 max-lg:landscape:px-3 max-lg:landscape:pt-2 max-lg:landscape:pb-2 max-lg:landscape:leading-4">
                <span className="inline-flex items-center gap-1.5 sm:gap-2">
                  <LockKeyhole aria-hidden="true" className="size-4" />
                  {t("secureCheckout")}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Blocks the drawer while a cart change is on its way */}
        {updating && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/50">
            <div className="size-6 animate-spin rounded-full border border-foreground border-t-transparent motion-reduce:animate-none" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
