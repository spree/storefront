"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { accountInlineLinkClassName } from "@/components/account/AccountUi";
import { BUSINESS_REGISTRATION_PATH } from "@/lib/companies";

/**
 * Leads a guest who buys for a business to registering with their company.
 * Only for a store that takes registrations.
 */
export function BusinessPrompt({
  basePath,
  onNavigate,
}: {
  basePath: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations("company.register");
  return (
    <p>
      {t("promptTitle")}{" "}
      <Link
        href={`${basePath}${BUSINESS_REGISTRATION_PATH}`}
        className={accountInlineLinkClassName}
        onClick={onNavigate}
      >
        {t("title")}
      </Link>
    </p>
  );
}
