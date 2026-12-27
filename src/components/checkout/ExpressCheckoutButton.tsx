"use client";

import { useEffect } from "react";
import { ExpressCheckoutPlaceholder } from "@/components/checkout/ExpressCheckoutPlaceholder";
import { useGatewayModule } from "@/hooks/useGatewayModule";
import {
  type ExpressCheckoutButtonProps,
  expressCheckoutGateway,
} from "@/lib/payments";
import { canOfferExpressCheckout } from "@/lib/utils/express-checkout";

/**
 * The wallet buttons of the cart's gateway. Its code downloads only for a cart
 * that can be offered express checkout, with the placeholder in its place
 * until then. When the code does not arrive the buttons are hidden, as when
 * the browser has no wallet.
 */
export function ExpressCheckoutButton(props: ExpressCheckoutButtonProps) {
  const { cart, showDivider, onAvailabilityChange } = props;
  const gateway = canOfferExpressCheckout(cart)
    ? expressCheckoutGateway(cart.payment_methods)
    : undefined;
  const { module, loading } = useGatewayModule(gateway);
  const ExpressButton = module?.ExpressButton;
  const unavailable = !loading && !ExpressButton;

  useEffect(() => {
    if (unavailable) onAvailabilityChange?.(false);
  }, [unavailable, onAvailabilityChange]);

  if (loading) return <ExpressCheckoutPlaceholder showDivider={showDivider} />;
  return ExpressButton ? <ExpressButton {...props} /> : null;
}
