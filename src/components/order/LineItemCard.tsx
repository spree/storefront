"use client";

import type { Order } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { LineItemGiftCardDetails } from "@/components/gift-cards/LineItemGiftCardDetails";
import { IntentLink } from "@/components/navigation/IntentLink";
import { ProductImage } from "@/components/ui/product-image";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { lineItemAmount } from "@/lib/utils/price";

interface LineItemCardProps {
  item: Order["items"][number];
  basePath: string;
}

/** One purchased line on the customer's order page. */
export function LineItemCard({ item, basePath }: LineItemCardProps) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const formatMoney = useFormatMoney();
  const productHref = `${basePath}/products/${item.slug}`;

  return (
    <div className="flex flex-col gap-5 border border-border bg-muted p-4 sm:flex-row sm:items-start sm:gap-6 sm:p-5">
      <IntentLink
        href={productHref}
        tabIndex={-1}
        aria-hidden="true"
        className="relative h-28 w-28 shrink-0 overflow-hidden bg-background"
      >
        <ProductImage
          src={item.thumbnail_url}
          alt=""
          fill
          className="object-cover"
          sizes="112px"
        />
      </IntentLink>

      <div className="min-w-0 flex-1">
        <h3 className="text-body font-light text-foreground">
          <IntentLink
            href={productHref}
            className="transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {item.name}
          </IntentLink>
        </h3>
        {item.options_text && (
          <p className="mt-1 text-sm font-light text-muted-foreground">
            {item.options_text}
          </p>
        )}
        <LineItemGiftCardDetails item={item} />
        <div className="mt-3 flex flex-wrap gap-2 text-sm font-light text-muted-foreground">
          <span className="inline-flex border border-border bg-background px-2.5 py-1">
            {t("qty", { quantity: item.quantity })}
          </span>
          <span className="inline-flex border border-border bg-background px-2.5 py-1">
            {formatMoney(item.price, item.currency, { unitPrice: true })}
          </span>
        </div>
        <IntentLink
          href={productHref}
          className="mt-4 inline-flex w-fit max-w-full items-center gap-1 text-body font-light text-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {t("orderAgain")}
        </IntentLink>
      </div>

      <div className="sm:w-32 sm:text-right">
        <p className="text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground">
          {tc("total")}
        </p>
        <p className="mt-2 text-body font-normal text-foreground">
          {formatMoney(lineItemAmount(item), item.currency)}
        </p>
      </div>
    </div>
  );
}
