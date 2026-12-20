"use client";

import { useTranslations } from "next-intl";
import { Loader2 } from "@/components/ui/icons";

/** The "or" rule between the express buttons and the rest of the form. */
export function ExpressCheckoutDivider() {
  const t = useTranslations("expressCheckout");

  return (
    <div className="mt-3 flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="text-[0.8125rem] leading-none text-muted-foreground uppercase">
        {t("or")}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** The spinner standing in for the express buttons until Stripe shows them. */
export function ExpressCheckoutSpinner({ visible }: { visible: boolean }) {
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center border border-border bg-background transition-opacity duration-300 motion-reduce:transition-none ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <Loader2
        aria-hidden="true"
        className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none"
      />
    </div>
  );
}

/**
 * Express Checkout while its code loads: the same frame the buttons render in
 * while Stripe checks for wallets, so the form below stays put. The button
 * component is client-only, and without this the server render has nothing
 * where the buttons later appear.
 */
export function ExpressCheckoutPlaceholder({
  showDivider = true,
}: {
  showDivider?: boolean;
}) {
  return (
    <div className="w-full">
      <div className="relative min-h-12">
        <ExpressCheckoutSpinner visible />
      </div>
      {showDivider && <ExpressCheckoutDivider />}
    </div>
  );
}
