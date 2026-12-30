"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { ResendConfirmation } from "@/components/company/ResendConfirmation";
import { Button } from "@/components/ui/button";
import { Building2 } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useStore } from "@/contexts/StoreContext";
import type { CompanyObstacle } from "@/lib/checkout";
import { companyEntryPath } from "@/lib/companies";

/** Says which company the order lacks, and how the shopper can get one. */
export function CompanyObstacleNotice({
  obstacle,
  basePath,
  ref,
}: {
  obstacle: CompanyObstacle;
  basePath: string;
  ref?: Ref<HTMLDivElement>;
}) {
  const t = useTranslations("checkout.company");
  const th = useTranslations("hiddenPrices");
  const ts = useTranslations("company.status");
  const tc = useTranslations("company.register");
  const { supportEmail } = useStore();
  const { isAuthenticated, loading } = useAuth();
  const guest = obstacle === "register" && !loading && !isAuthenticated;

  return (
    <div
      ref={ref}
      role="alert"
      className="flex scroll-mt-6 gap-4 border border-border bg-muted p-5"
    >
      <Building2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 space-y-2">
        <h2 className="text-body font-normal text-foreground">
          {t(`${obstacle}.title`)}
        </h2>
        <p className="text-body font-light text-muted-foreground">
          {t(`${obstacle}.description`)}
        </p>
        {obstacle === "confirm_email" ? (
          <ResendConfirmation />
        ) : obstacle === "register" || obstacle === "approval" ? (
          <Button asChild variant="link" className="h-auto p-0">
            <Link href={companyEntryPath(basePath, { guest })}>
              {guest ? tc("title") : th(`${obstacle}.action`)}
            </Link>
          </Button>
        ) : (
          obstacle === "company_only" &&
          supportEmail && (
            <Button asChild variant="link" className="h-auto p-0">
              <a href={`mailto:${supportEmail}`}>{ts("contactStore")}</a>
            </Button>
          )
        )}
      </div>
    </div>
  );
}
