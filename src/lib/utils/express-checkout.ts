import type { Cart } from "@spree/sdk";
import { hasPayableTotal, walletCanMeetRequirements } from "@/lib/checkout";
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
  // What the sheet cannot ask for, such as an order field, has to be on the cart
  // first — otherwise completion refuses the order.
  return walletCanMeetRequirements(cart);
}
