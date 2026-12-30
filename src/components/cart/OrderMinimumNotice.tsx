import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";

interface OrderMinimumNoticeProps {
  cart: Pick<
    Cart,
    | "below_order_minimum"
    | "currency"
    | "order_minimum"
    | "order_minimum_shortfall"
  >;
  className?: string;
}

/**
 * How much more the buyer has to add before Spree takes the order. Their
 * catalogs set the minimum, and Spree measures it against the subtotal. Shows
 * nothing once it is met, for a buyer without one, and where prices are hidden.
 */
export function OrderMinimumNotice({
  cart,
  className,
}: OrderMinimumNoticeProps) {
  const t = useTranslations("cart");
  const formatMoney = useFormatMoney();

  return (
    // Always there, so a screen reader hears the amount change with the cart.
    // No margin of its own: a parent's `space-y` would leave a gap while empty.
    <div role="status" className="m-0">
      {cart.below_order_minimum && (
        <p className={className}>
          {t("belowOrderMinimum", {
            shortfall: formatMoney(cart.order_minimum_shortfall, cart.currency),
            minimum: formatMoney(cart.order_minimum, cart.currency),
          })}
        </p>
      )}
    </div>
  );
}
