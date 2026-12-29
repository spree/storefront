import type { LocaleCode } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import { AccountEmptyState } from "@/components/account/AccountUi";
import { Building2 } from "@/components/ui/icons";
import type { CompanyRefusal } from "@/lib/companies";

/** Shown in place of a company page Spree would not give. */
export async function CompanyProblem({
  reason,
  locale,
}: {
  reason: CompanyRefusal;
  locale: LocaleCode;
}) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "company",
  });
  const kind =
    reason === "forbidden" || reason === "not_found" ? reason : "error";

  return (
    <AccountEmptyState
      as="h1"
      icon={<Building2 aria-hidden="true" className="h-5 w-5" />}
      title={t(`problems.${kind}.title`)}
      description={t(`problems.${kind}.description`)}
    />
  );
}
