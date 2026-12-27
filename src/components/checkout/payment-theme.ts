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
