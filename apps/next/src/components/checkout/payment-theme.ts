/**
 * The storefront's design tokens as hex, for payment fields drawn inside a
 * gateway's iframe (Stripe Elements, Adyen card fields), where the page's CSS
 * variables can't reach and oklch isn't accepted. Mirrors globals.css: change
 * both together. Adyen's in-page form is themed in globals.css instead.
 */
export const CHECKOUT_COLORS = {
  foreground: "#0f0f0f", // --foreground
  mutedForeground: "#696969", // --muted-foreground
  border: "#e5e5e5", // --border
  muted: "#f7f7f7", // --muted
  background: "#ffffff", // --background
  destructive: "#df2225", // --destructive
  borderHover: "rgba(15, 15, 15, 0.4)", // border-foreground/40
} as const;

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
