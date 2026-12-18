"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Lock } from "@/components/ui/icons";
import { useHiddenPricing } from "@/contexts/HiddenPricingContext";
import { cn } from "@/lib/utils";

/**
 * Rendered in place of a price when the viewer isn't entitled to see it (a guest
 * on a `prices_hidden` channel). Links to the wholesale sign-in, returning the
 * buyer to the page they were on. Renders nothing outside a HiddenPricingProvider
 * — so on the DTC storefront a genuinely absent price stays silent.
 */
export function HiddenPricePrompt({ className }: { className?: string }) {
  const hiddenPricing = useHiddenPricing();
  const t = useTranslations("wholesale");

  if (!hiddenPricing) return null;

  return (
    <Link
      href={hiddenPricing.signInHref}
      className={cn(
        // Keeps the prompt clickable when a host card covers itself with a
        // stretched-link overlay (ProductCard).
        "relative z-10",
        className ??
          "inline-flex items-center gap-1.5 text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
      )}
    >
      <Lock aria-hidden="true" className="h-3 w-3" />
      {t("hiddenPrice.signInForPricing")}
    </Link>
  );
}
