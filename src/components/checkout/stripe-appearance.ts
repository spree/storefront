import type { Appearance, StripeElementsOptions } from "@stripe/stripe-js";

/**
 * Stripe Elements render in Stripe's own iframe, so the storefront's CSS
 * can't reach them. This mirrors the design tokens in globals.css (as hex:
 * Stripe takes no oklch) and the Input, Label and FieldError components.
 * Change both together.
 */
const COLORS = {
  foreground: "#0f0f0f", // --foreground
  mutedForeground: "#696969", // --muted-foreground
  border: "#e5e5e5", // --border
  muted: "#f7f7f7", // --muted
  background: "#ffffff", // --background
  destructive: "#df2225", // --destructive
  borderHover: "rgba(15, 15, 15, 0.4)", // border-foreground/40
} as const;

/**
 * The iframe can't use the page's self-hosted Inter Tight, so Elements load
 * it themselves, in the two weights the form uses.
 */
export const STRIPE_FONTS: StripeElementsOptions["fonts"] = [
  {
    cssSrc:
      "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400&display=swap",
  },
];

export const STRIPE_APPEARANCE: Appearance = {
  theme: "stripe",
  variables: {
    fontFamily: '"Inter Tight", system-ui, sans-serif',
    fontSizeBase: "15px", // text-body
    fontWeightLight: "300",
    fontWeightNormal: "300",
    fontWeightMedium: "400",
    fontLineHeight: "1.25",
    colorPrimary: COLORS.foreground,
    colorText: COLORS.foreground,
    colorTextSecondary: COLORS.mutedForeground,
    colorTextPlaceholder: COLORS.mutedForeground,
    colorBackground: COLORS.background,
    colorDanger: COLORS.destructive,
    colorIcon: COLORS.mutedForeground,
    borderRadius: "0px", // square, like Input
    spacingUnit: "4px",
    gridRowSpacing: "20px", // FieldGroup gap-5
    gridColumnSpacing: "12px",
    focusBoxShadow: "none",
    focusOutline: "none",
  },
  rules: {
    // Input: h-12, px-4, a 1px border that darkens on hover and focus.
    ".Input": {
      border: `1px solid ${COLORS.border}`,
      boxShadow: "none",
      padding: "14px 16px",
      fontWeight: "300",
      transition: "border-color 150ms ease",
    },
    ".Input:hover": { borderColor: COLORS.borderHover },
    ".Input:focus": { borderColor: COLORS.foreground, boxShadow: "none" },
    ".Input--invalid": {
      borderColor: COLORS.destructive,
      boxShadow: "none",
      color: COLORS.foreground,
    },
    ".Input:disabled": {
      backgroundColor: COLORS.muted,
      color: COLORS.mutedForeground,
    },
    // Label: text-sm, normal weight, 8px above the field.
    ".Label": {
      fontSize: "14px",
      fontWeight: "400",
      color: COLORS.foreground,
      marginBottom: "8px",
    },
    // FieldError: small destructive text under the field.
    ".Error": { fontSize: "13px", marginTop: "6px" },
    // Payment method tabs: bordered squares; the chosen one gets a dark border.
    ".Tab": {
      border: `1px solid ${COLORS.border}`,
      boxShadow: "none",
      padding: "12px 16px",
    },
    ".Tab:hover": { borderColor: COLORS.borderHover, color: COLORS.foreground },
    ".Tab--selected, .Tab--selected:hover, .Tab--selected:focus": {
      borderColor: COLORS.foreground,
      boxShadow: "none",
      color: COLORS.foreground,
    },
    ".Tab:focus": { boxShadow: "none", borderColor: COLORS.foreground },
    ".TabLabel": { fontWeight: "400" },
    ".Block": { border: `1px solid ${COLORS.border}`, boxShadow: "none" },
    ".CheckboxInput": {
      border: `1px solid ${COLORS.border}`,
      boxShadow: "none",
    },
    ".CheckboxInput--checked": { backgroundColor: COLORS.foreground },
  },
};
