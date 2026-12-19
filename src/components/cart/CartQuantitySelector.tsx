"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";

type CartQuantitySelectorProps = {
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  disabled?: boolean;
  /** The drawer uses a smaller stepper than the cart page. */
  size?: "drawer" | "page";
};

/**
 * The bordered "- [n] +" stepper of cart lines. Typing a quantity commits it
 * on blur or Enter; Escape cancels the edit without closing the drawer.
 */
export function CartQuantitySelector({
  quantity,
  onQuantityChange,
  disabled = false,
  size = "page",
}: CartQuantitySelectorProps) {
  const t = useTranslations("common");
  // Holds the raw text while the shopper types; null means "not editing", so
  // the shown value follows the quantity prop between edits without an effect.
  const [draft, setDraft] = useState<string | null>(null);
  const isDrawer = size === "drawer";

  const commitDraft = () => {
    if (draft === null) return;
    setDraft(null);
    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) return;
    const next = Math.max(1, parsed);
    if (next !== quantity) {
      onQuantityChange(next);
    }
  };

  const stepButtonClassName = cn(
    "flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
    isDrawer
      ? "h-8 w-8 text-base font-light sm:h-10 sm:w-10 max-lg:landscape:h-8 max-lg:landscape:w-8"
      : "h-12 w-12 text-base font-light",
  );

  return (
    <div
      data-disabled={disabled}
      className="inline-flex items-center rounded-none border border-border bg-background text-foreground transition-colors motion-reduce:transition-none data-[disabled=false]:hover:not-focus-within:border-foreground/40 data-[disabled=false]:focus-within:border-foreground"
    >
      <button
        type="button"
        aria-label={t("decreaseQuantity")}
        className={stepButtonClassName}
        disabled={disabled || quantity <= 1}
        onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
      >
        -
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        aria-label={t("quantity")}
        className={cn(
          "border-x border-border bg-background px-0 text-center text-body font-light text-foreground outline-none transition-colors motion-reduce:transition-none enabled:hover:not-focus:border-foreground/40 focus:border-foreground focus:bg-muted disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
          isDrawer
            ? "h-8 w-10 sm:h-10 sm:w-12 max-lg:landscape:h-8 max-lg:landscape:w-10"
            : "h-12 w-12",
        )}
        value={draft ?? String(quantity)}
        disabled={disabled}
        // Marks an edit in progress: the cart drawer's dialog hears Escape
        // before this input does, and keeps itself open while this is set.
        data-quantity-editing={draft !== null ? "" : undefined}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
        onFocus={(event) => event.target.select()}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape" && draft !== null) {
            // While editing, Escape cancels the edit and nothing else: the
            // stepper sits inside the cart drawer, which would close too.
            // ui-sdk ignores an Escape whose default is prevented; React
            // handles this one first, both listening on the document.
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
          }
        }}
      />
      <button
        type="button"
        aria-label={t("increaseQuantity")}
        className={stepButtonClassName}
        disabled={disabled}
        onClick={() => onQuantityChange(quantity + 1)}
      >
        +
      </button>
    </div>
  );
}
