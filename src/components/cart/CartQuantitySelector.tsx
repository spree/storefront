"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { QuantityRuleNote } from "@/components/cart/QuantityRuleNote";
import {
  type QuantityCorrection,
  useQuantityInput,
} from "@/hooks/useQuantityInput";
import {
  isRestricted,
  NO_QUANTITY_RULE,
  type QuantityRule,
} from "@/lib/quantity-rules";
import { cn } from "@/lib/utils";

type CartQuantitySelectorProps = {
  quantity: number;
  /** Resolves false when the line did not get the quantity. */
  onQuantityChange: (quantity: number) => Promise<boolean>;
  disabled?: boolean;
  /** How many the shopper may order. Any quantity from 1 when left out. */
  rule?: QuantityRule;
  /** Units of the same variant on the cart's other lines. */
  alreadyInCart?: number;
  /** The drawer uses a smaller stepper than the cart page. */
  size?: "drawer" | "page";
};

/**
 * The bordered "- [n] +" stepper of cart lines. Typing a quantity commits it
 * on blur or Enter; Escape cancels the edit without closing the drawer. The
 * words about the rule take a row of their own in the wrapping flex row that
 * holds the stepper and the remove button.
 */
export function CartQuantitySelector({
  quantity,
  onQuantityChange,
  disabled = false,
  rule = NO_QUANTITY_RULE,
  alreadyInCart = 0,
  size = "page",
}: CartQuantitySelectorProps) {
  const t = useTranslations("common");
  const noteId = useId();
  const [correction, setCorrection] = useState<QuantityCorrection | null>(null);
  const { editing, canDecrease, decrease, increase, inputProps } =
    useQuantityInput({
      quantity,
      onQuantityChange: async (next) => {
        // A correction that never took effect must not show up later, when the
        // line gets that quantity some other way.
        if ((await onQuantityChange(next)) === false) setCorrection(null);
      },
      rule,
      alreadyInCart,
      onCorrection: setCorrection,
    });
  const isDrawer = size === "drawer";

  const stepButtonClassName = cn(
    "flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
    isDrawer
      ? "h-8 w-8 text-base font-light sm:h-10 sm:w-10 max-lg:landscape:h-8 max-lg:landscape:w-8"
      : "h-12 w-12 text-base font-light",
  );

  return (
    <>
      <div
        data-disabled={disabled}
        className="inline-flex items-center rounded-none border border-border bg-background text-foreground transition-colors motion-reduce:transition-none data-[disabled=false]:hover:not-focus-within:border-foreground/40 data-[disabled=false]:focus-within:border-foreground"
      >
        <button
          type="button"
          aria-label={t("decreaseQuantity")}
          className={stepButtonClassName}
          disabled={disabled || !canDecrease}
          onClick={decrease}
        >
          -
        </button>
        <input
          {...inputProps}
          aria-label={t("quantity")}
          aria-describedby={isRestricted(rule) ? noteId : undefined}
          className={cn(
            "border-x border-border bg-background px-0 text-center text-body font-light text-foreground outline-none transition-colors motion-reduce:transition-none enabled:hover:not-focus:border-foreground/40 focus:border-foreground focus:bg-muted disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
            isDrawer
              ? "h-8 w-10 sm:h-10 sm:w-12 max-lg:landscape:h-8 max-lg:landscape:w-10"
              : "h-12 w-12",
          )}
          disabled={disabled}
          // Marks an edit in progress: the cart drawer's dialog hears Escape
          // before this input does, and keeps itself open while this is set.
          data-quantity-editing={editing ? "" : undefined}
        />
        <button
          type="button"
          aria-label={t("increaseQuantity")}
          className={stepButtonClassName}
          disabled={disabled}
          onClick={increase}
        >
          +
        </button>
      </div>
      <QuantityRuleNote
        id={noteId}
        rule={rule}
        quantity={quantity}
        alreadyInCart={alreadyInCart}
        correction={correction}
        className="order-last basis-full"
      />
    </>
  );
}
