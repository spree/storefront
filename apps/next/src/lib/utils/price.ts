import { multiplyMoney } from "@spree/sdk";

// The rules the page shares with its JSON-LD and Markdown live in
// @spree/storefront, so the two cannot disagree on a price or variant.
export { initialVariant, strikethroughAmount } from "@spree/storefront/seo";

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
