import {
  compareMoney,
  multiplyMoney,
  type Price,
  type Product,
  type Variant,
} from "@spree/sdk";

/**
 * The amount to show struck through beside a reduced price: the price before
 * a price list took effect, or else the compare-at price. Null when the price
 * is not reduced, or when prices are hidden.
 */
export function strikethroughAmount(
  price: Price | null | undefined,
  originalPrice: Price | null | undefined,
): string | null {
  const amount = price?.amount;
  if (!amount) return null;

  if (originalPrice?.amount && compareMoney(amount, originalPrice.amount) < 0) {
    return originalPrice.amount;
  }
  if (
    price.compare_at_amount &&
    compareMoney(amount, price.compare_at_amount) < 0
  ) {
    return price.compare_at_amount;
  }
  return null;
}

/**
 * The line's price times quantity, before discounts, fees and added tax. This
 * is what `cart.item_total` sums, so line amounts add up to the Subtotal row;
 * discounts and tax have their own rows. Null when prices are hidden.
 */
export function lineItemAmount(item: {
  price: string | null;
  quantity: number;
}): string | null {
  return item.price ? multiplyMoney(item.price, item.quantity) : null;
}

/**
 * The variant a product page shows first: the one a `?variant=` link asks
 * for when the product has it, even out of stock (the link names it, and
 * the page shows it as out of stock), else the default variant, else the first one that can be bought, else the first one. The
 * page's price, SKU and stock read from it until the shopper picks another.
 */
export function initialVariant(
  product: Pick<Product, "default_variant" | "variants">,
  requestedId?: string | null,
): Variant | null {
  const variants = (product.variants ?? []).filter(Boolean);
  const requested = requestedId
    ? [...variants, product.default_variant].find(
        (variant) => variant?.id === requestedId,
      )
    : undefined;
  return (
    requested ??
    product.default_variant ??
    variants.find((variant) => variant.purchasable) ??
    variants[0] ??
    null
  );
}
