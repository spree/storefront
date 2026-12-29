"use client";

import type { PricingAccess } from "@spree/sdk";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Lock } from "@/components/ui/icons";
import { useHiddenPricing } from "@/contexts/HiddenPricingContext";
import { useHiddenPriceReason } from "@/hooks/useHiddenPriceReason";
import { cn } from "@/lib/utils";

interface HiddenPricePromptProps {
  /** Why Spree withholds the price (`pricing_access`). */
  access?: PricingAccess | null;
  className?: string;
}

/**
 * Rendered in place of a price the store withholds: the reason in a few words,
 * linked to the page that can change it. Renders nothing when a price is
 * absent without a reason, because then it is missing, not hidden.
 *
 * The wholesale portal signs its guests in on a page of its own, which its
 * HiddenPricingProvider names.
 */
export function HiddenPricePrompt({
  access,
  className,
}: HiddenPricePromptProps) {
  const hiddenPricing = useHiddenPricing();
  const t = useTranslations("wholesale");

  if (hiddenPricing) {
    return (
      <Prompt href={hiddenPricing.signInHref} className={className}>
        {t("hiddenPrice.signInForPricing")}
      </Prompt>
    );
  }
  return access ? <ReasonPrompt access={access} className={className} /> : null;
}

function ReasonPrompt({
  access,
  className,
}: {
  access: PricingAccess;
  className?: string;
}) {
  const t = useTranslations("hiddenPrices");
  const hidden = useHiddenPriceReason(access);
  if (!hidden) return null;
  return (
    <Prompt href={hidden.href} className={className}>
      {t(`${hidden.reason}.label`)}
    </Prompt>
  );
}

function Prompt({
  href,
  className,
  children,
}: {
  /** Plain text when there is nowhere to send the shopper. */
  href: string | null;
  className?: string;
  children: ReactNode;
}) {
  const classes =
    className ??
    "inline-flex items-center gap-1.5 text-sm font-light text-muted-foreground";
  const content = (
    <>
      <Lock aria-hidden="true" className="h-3 w-3 shrink-0" />
      {children}
    </>
  );
  if (!href) return <span className={classes}>{content}</span>;
  return (
    <Link
      href={href}
      className={cn(
        // Keeps the prompt clickable when a host card covers itself with a
        // stretched-link overlay (ProductCard).
        "relative z-10 underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        classes,
      )}
    >
      {content}
    </Link>
  );
}
