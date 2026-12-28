import type { Cart } from "@spree/sdk";
import { awaitsShopperFields, hasPayableTotal } from "@/lib/checkout";
import { expressCheckoutGateway } from "@/lib/payments";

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
  // A wallet charges from its own sheet, which cannot ask for order fields, so
  // it waits until the cart has what the merchant requires of them — otherwise
  // the payment is taken and completion then refuses the order.
  return !awaitsShopperFields(cart);
}
