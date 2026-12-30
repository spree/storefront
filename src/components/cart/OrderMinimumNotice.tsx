import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { CircleAlert } from "@/components/ui/icons";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { cn } from "@/lib/utils";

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
        // The status around it announces it, politely: it is no error.
        <Alert role="none" className={cn("bg-muted", className)}>
          <CircleAlert />
          <AlertTitle>
            {t("belowOrderMinimum", {
              shortfall: formatMoney(
                cart.order_minimum_shortfall,
                cart.currency,
              ),
              minimum: formatMoney(cart.order_minimum, cart.currency),
            })}
          </AlertTitle>
        </Alert>
      )}
    </div>
  );
}
