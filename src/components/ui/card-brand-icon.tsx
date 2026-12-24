"use client";

import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";
import { getCardIconType } from "@/lib/utils/credit-card";

const CardBrandDrawing = dynamic(
  () =>
    import("@/components/ui/card-brand-icons").then((mod) => ({
      default: mod.CardBrandDrawing,
    })),
  { loading: () => null },
);

interface CardBrandIconProps {
  /** The brand as the Store API names it, e.g. `visa` or `american_express`. */
  brand: string;
  /** Sets the width; the height follows. */
  className?: string;
}

/**
 * A card brand's logo. The drawings load only where a card is shown, and the
 * box keeps their size until then so nothing moves.
 */
export function CardBrandIcon({ brand, className }: CardBrandIconProps) {
  return (
    <span className={cn("block aspect-[780/500] w-10 shrink-0", className)}>
      <CardBrandDrawing type={getCardIconType(brand)} />
    </span>
  );
}
