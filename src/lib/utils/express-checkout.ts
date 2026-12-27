import type { Cart } from "@spree/sdk";
import { expressCheckoutGateway } from "@/lib/payments";
import { awaitsShopperFields } from "@/lib/utils/custom-fields";

/**
 * Whether an order has a positive payable total. Express Checkout requires a
 * positive `amount`; a null total (money fields hidden for a prices-hidden
 * guest cart) or a zero total has no valid payable amount, so the caller must skip Express Checkout entirely rather than send `amount: 0`.
 */
export function hasPayableTotal(order: Cart): boolean {
  const total = order.total ?? order.item_total;
  if (total == null) return false;
  const n = Number(total);
  return Number.isFinite(n) && n > 0;
}

/**
 * Whether a cart can be offered Express Checkout at all, before its gateway
 * says which wallets the browser has. Known on the server, so checkout can
 * hold the buttons' place from its first paint.
 */
export function canOfferExpressCheckout(cart: Cart): boolean {
  // Express Checkout needs a positive payable amount. A prices-hidden cart has
  // a null total, which would otherwise ask the gateway for `amount: 0` and
  // break the flow.
  if (!hasPayableTotal(cart)) return false;
  // A method Spree sends without what its gateway needs is misconfigured, so
  // Express Checkout uses the first one that has it, and is unavailable when
  // none does.
  if (!expressCheckoutGateway(cart.payment_methods)) return false;
  // A wallet charges from its own sheet, which cannot ask for the order fields
  // the merchant requires, so it waits until the cart has them — otherwise the
  // payment is taken and completion then refuses the order.
  return !awaitsShopperFields(cart);
}
