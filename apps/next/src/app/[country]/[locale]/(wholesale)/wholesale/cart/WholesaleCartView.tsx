"use client";

import type { LineItem } from "@spree/sdk";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { QuantityPickerField } from "@/components/cart/QuantityPickerField";
import { Button } from "@/components/ui/button";
import { Check, Tag } from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import { useCart } from "@/contexts/CartContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { extractBasePath } from "@/lib/utils/path";
import { WHOLESALE_MIN_QUANTITY } from "@/lib/wholesale";

/** A quiet sentence-case text action with a thin underline, as on the cart page. */
const TEXT_LINK_CLASS =
  "text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/**
 * Wholesale cart view. Reads the wholesale-bound cart from useCart() (the gate
 * wraps this subtree in a wholesale <CartProvider>). "Continue shopping" returns
 * to the wholesale catalog; the checkout button hands off to the shared
 * (checkout) flow, which resolves the wholesale surface from the cart id.
 */
export function WholesaleCartView() {
  const { cart, loading, updating, updateItem, removeItem } = useCart();
  const pathname = usePathname();
  // extractBasePath strips to /{country}/{locale}; the shared checkout lives there.
  const storeBase = extractBasePath(pathname);
  const wholesaleBase = `${storeBase}/wholesale`;
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const tw = useTranslations("wholesale");
  const formatMoney = useFormatMoney();

  const handleRemove = async (item: LineItem) => {
    await removeItem(item.id);
  };

  if (loading) {
    return (
      <section aria-hidden="true" className="w-full px-4 py-6 lg:px-8 lg:py-8">
        <div className="animate-pulse motion-reduce:animate-none">
          <div className="mb-8 h-8 w-48 rounded-none bg-muted md:h-9" />
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 rounded-none bg-muted" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!cart?.items || cart.items.length === 0) {
    return (
      <section className="w-full px-4 py-10 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-3xl border-y border-border py-16 text-center sm:py-24">
          <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {t("emptyCart")}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-body font-light text-muted-foreground">
            {tw("cart.emptyDescription")}
          </p>
          <div className="mt-10 flex justify-center">
            <Button className="min-w-56 px-8" asChild>
              <Link href={wholesaleBase}>{tw("cart.browseCatalog")}</Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full px-4 py-6 lg:px-8 lg:py-8">
      <div className="space-y-6 lg:space-y-8">
        <header>
          <h1 className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {tw("cart.title")}
          </h1>
        </header>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
          <section>
            <ul>
              {cart.items.map((item) => (
                <li
                  key={item.id}
                  className="border-t border-border first:border-t-0"
                >
                  <div className="flex items-stretch gap-5 py-8 lg:gap-6">
                    <div className="relative aspect-product w-24 shrink-0 overflow-hidden bg-muted sm:w-28">
                      <ProductImage
                        src={item.thumbnail_url}
                        alt={item.name}
                        fill
                        className="h-full w-full object-cover object-center"
                        sizes="(min-width: 640px) 112px, 96px"
                      />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="grid grid-cols-[minmax(0,1fr)_max-content] items-start gap-x-4">
                        <div className="min-w-0 max-w-xl">
                          <h3 className="text-body font-light text-foreground break-words">
                            {item.name}
                          </h3>
                          {item.options_text && (
                            <p className="mt-2 text-sm font-light text-muted-foreground">
                              {item.options_text}
                            </p>
                          )}
                          {item.quantity < WHOLESALE_MIN_QUANTITY ? (
                            <p className="mt-3 flex items-start gap-1.5 text-sm font-light text-muted-foreground">
                              <Tag
                                aria-hidden="true"
                                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              />
                              {tw("cart.unlockNudge", {
                                count: WHOLESALE_MIN_QUANTITY - item.quantity,
                              })}
                            </p>
                          ) : (
                            <p className="mt-3 flex items-start gap-1.5 text-body font-light text-foreground">
                              <Check
                                aria-hidden="true"
                                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              />
                              {tw("cart.tradePriceApplied")}
                            </p>
                          )}
                        </div>

                        <p className="shrink-0 text-right text-sm leading-5 text-foreground">
                          {formatMoney(item.price, item.currency, {
                            unitPrice: true,
                          }) || "—"}
                        </p>
                      </div>

                      <div className="mt-auto flex flex-wrap items-end gap-x-5 gap-y-4 pt-6">
                        <QuantityPickerField
                          quantity={item.quantity}
                          onQuantityChange={(quantity) =>
                            updateItem(item.id, quantity)
                          }
                          disabled={updating}
                        />
                        <button
                          type="button"
                          aria-label={t("removeItemLabel", { name: item.name })}
                          onClick={() => handleRemove(item)}
                          disabled={updating}
                          className={`${TEXT_LINK_CLASS} disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                          {tc("remove")}
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <section className="border border-border bg-background p-6 sm:p-7">
              <h2 className="text-xl font-light tracking-tight text-foreground">
                {tc("orderSummary")}
              </h2>

              <dl className="mt-5 space-y-3 text-body font-light text-muted-foreground">
                <div className="flex items-center justify-between gap-4">
                  <dt>{tc("subtotal")}</dt>
                  <dd className="text-foreground">
                    {formatMoney(cart.item_total, cart.currency) || "—"}
                  </dd>
                </div>
                {cart.discount_total && parseFloat(cart.discount_total) < 0 && (
                  <div className="flex items-center justify-between gap-4 text-foreground">
                    <dt>{tc("discount")}</dt>
                    <dd>{formatMoney(cart.discount_total, cart.currency)}</dd>
                  </div>
                )}
                {cart.tax_total && parseFloat(cart.tax_total) > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt>{tc("tax")}</dt>
                    <dd className="text-foreground">
                      {formatMoney(cart.tax_total, cart.currency)}
                    </dd>
                  </div>
                )}
              </dl>

              <dl className="mt-6 border-t border-border pt-5">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-body font-normal text-foreground">
                    {tc("total")}
                  </dt>
                  <dd className="text-body font-normal text-foreground">
                    {formatMoney(cart.total, cart.currency) || "—"}
                  </dd>
                </div>
              </dl>

              <Button className="mt-7 w-full" asChild>
                <Link href={`${storeBase}/checkout/${cart.id}`}>
                  {t("proceedToCheckout")}
                </Link>
              </Button>
              <Link
                href={wholesaleBase}
                className={`${TEXT_LINK_CLASS} mt-3 flex w-full justify-center text-center`}
              >
                {tw("cart.browseCatalog")}
              </Link>
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
}
