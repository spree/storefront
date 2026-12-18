"use client";

import type { CurrencyCode } from "@spree/sdk";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { cn } from "@/lib/utils";

type CartPriceProps = {
  amount: string | null | undefined;
  /** Shown struck through when it is higher than `amount`. */
  compareAtAmount?: string | null;
  currency: CurrencyCode;
  className?: string;
  unitPrice?: boolean;
  variant?: "default" | "detail" | "listing";
};

/** A price with its optional compare-at price, in the cart's type roles. */
export function CartPrice({
  amount,
  compareAtAmount,
  currency,
  className,
  unitPrice = false,
  variant = "default",
}: CartPriceProps) {
  const formatMoney = useFormatMoney();
  const isListing = variant === "listing";
  const isDetail = variant === "detail";
  const showCompareAt =
    compareAtAmount != null &&
    amount != null &&
    Number.parseFloat(compareAtAmount) > Number.parseFloat(amount);

  return (
    <span
      className={cn(
        "flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 text-foreground",
        isListing && "text-body font-light",
        isDetail && "text-body font-light",
        !isListing && !isDetail && "text-body font-light",
        className,
      )}
    >
      <span>{formatMoney(amount, currency, { unitPrice })}</span>
      {showCompareAt && (
        <span
          className={cn(
            "text-muted-foreground line-through",
            isListing && "text-sm",
            isDetail && "text-sm leading-none",
          )}
        >
          {formatMoney(compareAtAmount, currency, { unitPrice })}
        </span>
      )}
    </span>
  );
}
