"use client";

import type { PricingAccess } from "@spree/sdk";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { BusinessPrompt } from "@/components/company/BusinessPrompt";
import { ResendConfirmation } from "@/components/company/ResendConfirmation";
import { Button } from "@/components/ui/button";
import { useStore } from "@/contexts/StoreContext";
import { useHiddenPriceReason } from "@/hooks/useHiddenPriceReason";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";

/**
 * Says why the store withholds prices, with the way to get them. Shown where
 * a price leads to a purchase: the product page and the cart. A card in a
 * grid has `HiddenPricePrompt`.
 */
export function HiddenPriceNotice({
  access,
  className,
  onNavigate,
}: {
  access: PricingAccess;
  className?: string;
  /** Called when the shopper follows the way out, such as to close a drawer. */
  onNavigate?: () => void;
}) {
  const t = useTranslations("hiddenPrices");
  const tc = useTranslations("company.register");
  const { supportEmail } = useStore();
  const basePath = extractBasePath(usePathname());
  const hidden = useHiddenPriceReason(access);
  if (!hidden) return null;
  const { reason, href, guest, offerBusiness } = hidden;

  return (
    <div className={cn("space-y-4", className)}>
      <p className="text-body font-light text-foreground">
        {t(`${reason}.description`)}
      </p>
      {reason === "confirm_email" && <ResendConfirmation />}
      {href &&
        (reason === "sign_in" ||
          reason === "register" ||
          reason === "approval") && (
          <Button asChild className="w-full">
            <Link href={href} onClick={onNavigate}>
              {reason === "register" && guest
                ? tc("title")
                : t(`${reason}.action`)}
            </Link>
          </Button>
        )}
      {offerBusiness && (
        <div className="text-sm font-light text-muted-foreground">
          <BusinessPrompt basePath={basePath} onNavigate={onNavigate} />
        </div>
      )}
      {!href && supportEmail && <ContactStore email={supportEmail} />}
    </div>
  );
}

function ContactStore({ email }: { email: string }) {
  const t = useTranslations("company.status");
  return (
    <Button asChild variant="secondary" className="w-full">
      <a href={`mailto:${email}`}>{t("contactStore")}</a>
    </Button>
  );
}
