import { CHECKOUT_COLORS } from "@/components/checkout/payment-theme";

/**
 * Adyen's card number, expiry and security code fields: text set like the
 * storefront's inputs. The iframe can't load Inter Tight, so it falls back to
 * the system sans-serif.
 */
export const ADYEN_CARD_FIELD_STYLES = {
  base: {
    color: CHECKOUT_COLORS.foreground,
    fontSize: "15px",
    fontWeight: "300",
    fontFamily: '"Inter Tight", system-ui, sans-serif',
  },
  placeholder: { color: CHECKOUT_COLORS.mutedForeground },
  error: { color: CHECKOUT_COLORS.destructive },
  validated: { color: CHECKOUT_COLORS.foreground },
};
