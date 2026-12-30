import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountEmptyState } from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { Building2 } from "@/components/ui/icons";

/** Shown where a company is registered, in a store that takes none. */
export async function RegistrationClosed({
  basePath,
  locale,
}: {
  basePath: string;
  locale: LocaleCode;
}) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "company.register",
  });

  return (
    <AccountEmptyState
      as="h1"
      icon={<Building2 aria-hidden="true" className="h-5 w-5" />}
      title={t("closedTitle")}
      description={t("closedDescription")}
      action={
        <Button variant="secondary" asChild>
          <Link href={`${basePath}/account`}>{t("backToAccount")}</Link>
        </Button>
      }
    />
  );
}
