"use client";

import type { OptionValue } from "@spree/sdk";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { ProductColorVariant } from "@/lib/utils/product-card";

interface ProductVariantSwatchesProps {
  activeVariantId: string | null;
  colorVariants: readonly ProductColorVariant[];
  label: string;
  onVariantChange: (variantId: string) => void;
}

/**
 * A row of colour swatches under a listing card. Hovering, focusing or
 * clicking one switches the card to that colour's variant.
 */
export function ProductVariantSwatches({
  activeVariantId,
  colorVariants,
  label,
  onVariantChange,
}: ProductVariantSwatchesProps) {
  if (colorVariants.length === 0) {
    return null;
  }

  return (
    // A fieldset so the label names the group. `relative z-10` lifts the row
    // above the card's stretched link overlay; `min-w-0` undoes the
    // fieldset's min-content width so the row can scroll. Keep the row
    // within the card so carousel overflow doesn't clip the first ring.
    <fieldset
      aria-label={label}
      className="relative z-10 mt-2 flex h-6 min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {colorVariants.map(({ optionValue, variant }) => {
        const isActive = activeVariantId === variant.id;
        const selectVariant = () => onVariantChange(variant.id);

        return (
          <button
            aria-label={optionValue.label}
            aria-pressed={isActive}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-foreground"
            key={optionValue.id}
            onClick={selectVariant}
            onFocus={(event) => {
              if (!event.currentTarget.matches(":focus-visible")) {
                return;
              }
              selectVariant();
            }}
            onMouseEnter={selectVariant}
            title={optionValue.label}
            type="button"
          >
            <span
              aria-hidden="true"
              className={cn(
                "block size-3.5 rounded-full border border-foreground/15 bg-muted",
                isActive && "ring-1 ring-foreground ring-offset-2",
              )}
              style={getVariantSwatchStyle(optionValue)}
            />
          </button>
        );
      })}
    </fieldset>
  );
}

/** The swatch's image, else its colour code; neither leaves the muted fill. */
export function getVariantSwatchStyle({
  color_code,
  image_url,
}: Pick<OptionValue, "color_code" | "image_url">): CSSProperties | undefined {
  if (image_url) {
    return {
      // Quotes, backslashes and newlines are percent-encoded so the URL
      // can't close the CSS string.
      backgroundImage: `url("${image_url.replace(/["\\\n]/g, encodeURIComponent)}")`,
      backgroundPosition: "center",
      backgroundSize: "cover",
    };
  }
  if (color_code) {
    return { backgroundColor: color_code };
  }
  return undefined;
}
