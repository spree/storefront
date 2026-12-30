import type { PriceBreak } from "@spree/sdk";
import { type QuantityRule, quantityAtLeast } from "@/lib/quantity-rules";

/**
 * The price breaks to show a buyer: what one unit costs from which quantity up,
 * smallest first. Spree decides who may see them and leaves the variant's
 * quantity rule out, so this puts each step at the first quantity that can be
 * ordered there: with a minimum of 36, "24+" reads "36+". A step the next one
 * replaces before any quantity can be ordered is left out.
 *
 * A step can cost more than the one before it. Empty when there is nothing to
 * show, which includes a caller who may not see breaks (`null`).
 */
export function orderableBreaks(
  breaks: PriceBreak[] | null | undefined,
  rule: QuantityRule,
): PriceBreak[] {
  return (breaks ?? []).flatMap((step, index, all) => {
    const from = quantityAtLeast(rule, step.min_quantity);
    const next = all[index + 1];
    return next && from >= next.min_quantity
      ? []
      : [{ ...step, min_quantity: from }];
  });
}

/**
 * The break a cart line of this many units gets, or null below the first.
 *
 * @param lineQuantity the units on one line. Spree adds up a variant's lines
 *   for a minimum, but never for a break.
 */
export function reachedBreak(
  breaks: PriceBreak[],
  lineQuantity: number,
): PriceBreak | null {
  return (
    breaks.findLast(({ min_quantity }) => min_quantity <= lineQuantity) ?? null
  );
}
