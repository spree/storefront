import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { AccountEmptyState } from "@/components/account/AccountUi";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { RegisterCompany } from "@/components/company/RegisterCompany";
import { Button } from "@/components/ui/button";
import { Building2 } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { canRegisterCompany } from "@/lib/companies";
import { getCompanyFields, getCompanyMemberships } from "@/lib/data/companies";
import { isCompanyRegistrationOpen } from "@/lib/data/store";

interface RegisterCompanyPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function RegisterCompanyPage({
  params,
}: RegisterCompanyPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const [memberships, open, customFields] = await Promise.all([
    getCompanyMemberships(),
    // Null when the store can't be asked, which must not read as "no".
    isCompanyRegistrationOpen().catch(() => null),
    getCompanyFields(),
  ]);

  if (!memberships.success) {
    return <CompanyProblem reason={memberships.reason} locale={locale} />;
  }
  if (!canRegisterCompany(memberships.data)) {
    redirect(`${basePath}/account/company`);
  }
  if (open === null) return <CompanyProblem reason="error" locale={locale} />;
  if (!open) return <RegistrationClosed basePath={basePath} locale={locale} />;

  return (
    <RegisterCompany
      basePath={basePath}
      country={country}
      customFields={customFields}
    />
  );
}

async function RegistrationClosed({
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
