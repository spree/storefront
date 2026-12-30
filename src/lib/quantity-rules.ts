import type { Variant } from "@spree/sdk";

/**
 * How many of a variant this buyer may order, as Spree resolved it from their
 * catalogs: at least `minimum`, then in steps of `multiple`.
 *
 * Spree applies a rule to the variant, not to a cart line. A variant can stand
 * on several lines (gift cards for different people), and adding it again joins
 * what the cart holds. So every function here takes `alreadyInCart`: the units
 * of the variant the cart holds apart from the quantity asked about. On a
 * product page that is all of them, on a cart line those of the other lines.
 *
 * The arithmetic mirrors `Spree::QuantityRule`. Pure, so the product page, the
 * cart and any order form agree.
 */
export interface QuantityRule {
  minimum: number;
  multiple: number;
}

/** Any quantity from 1. */
export const NO_QUANTITY_RULE: QuantityRule = { minimum: 1, multiple: 1 };

type VariantTerms = Pick<Variant, "minimum_order_quantity" | "order_multiple">;

/** The variant's rule; a variant that is missing has none. */
export function quantityRule(
  variant: VariantTerms | null | undefined,
): QuantityRule {
  if (!variant) return NO_QUANTITY_RULE;
  return {
    minimum: Math.max(1, variant.minimum_order_quantity || 1),
    multiple: Math.max(1, variant.order_multiple || 1),
  };
}

/** Whether the rule rules anything out, so the shopper has to be told of it. */
export function isRestricted(rule: QuantityRule): boolean {
  return rule.minimum > 1 || rule.multiple > 1;
}

/**
 * The smallest total Spree accepts; every other one is whole multiples above.
 * Steps count from the minimum: 50 in 24s is 50, 74, 98. A minimum of 1 is the
 * absence of one, so packs of 5 are 5, 10, 15 and not 1, 6, 11.
 */
function firstTotal({ minimum, multiple }: QuantityRule): number {
  return minimum > 1 ? minimum : multiple;
}

/** The smallest quantity at or above `quantity` that can be ordered. */
export function quantityAtLeast(
  rule: QuantityRule,
  quantity: number,
  alreadyInCart = 0,
): number {
  const first = firstTotal(rule);
  const total = Math.max(1, quantity) + alreadyInCart;
  const steps = Math.max(0, Math.ceil((total - first) / rule.multiple));
  return first + steps * rule.multiple - alreadyInCart;
}

/**
 * The largest quantity at or below `quantity` that can be ordered, or null
 * when there is none: the item can then only be removed.
 */
export function quantityAtMost(
  rule: QuantityRule,
  quantity: number,
  alreadyInCart = 0,
): number | null {
  const first = firstTotal(rule);
  const steps = Math.floor((quantity + alreadyInCart - first) / rule.multiple);
  if (steps < 0) return null;
  const allowed = first + steps * rule.multiple - alreadyInCart;
  return allowed >= 1 ? allowed : null;
}

/** Whether Spree accepts this quantity. */
export function isQuantityAllowed(
  rule: QuantityRule,
  quantity: number,
  alreadyInCart = 0,
): boolean {
  return (
    quantity >= 1 && quantityAtLeast(rule, quantity, alreadyInCart) === quantity
  );
}

/** How many units of a variant the cart's lines hold, leaving out one line. */
export function quantityInCart(
  items: { id: string; variant_id: string; quantity: number }[] | undefined,
  variantId: string | null | undefined,
  exceptItemId?: string,
): number {
  return (items ?? [])
    .filter((item) => item.variant_id === variantId && item.id !== exceptItemId)
    .reduce((sum, item) => sum + item.quantity, 0);
}
