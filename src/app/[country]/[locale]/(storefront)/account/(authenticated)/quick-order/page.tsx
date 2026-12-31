import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { QuickOrderForm } from "@/components/quick-order/QuickOrderForm";
import { Building2 } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { buyableCompanies } from "@/lib/companies";
import { getCompanyStanding } from "@/lib/data/companies";
import { getBuyingCompanyId } from "@/lib/spree";

interface QuickOrderPageProps {
  params: Promise<{ country: string; locale: string }>;
}

/** Quick order is for customers who can buy for a company right now. */
export default async function QuickOrderPage({ params }: QuickOrderPageProps) {
  await connection();
  const { locale } = routeParams(await params);
  const [t, standing, companyId] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "quickOrder" }),
    getCompanyStanding(),
    getBuyingCompanyId(),
  ]);

  if (!standing.success) {
    return <CompanyProblem reason={standing.reason} locale={locale} />;
  }
  if (buyableCompanies(standing.data.companies).length === 0) {
    return (
      <AccountEmptyState
        as="h1"
        icon={<Building2 aria-hidden="true" className="h-5 w-5" />}
        title={t("companyOnly.title")}
        description={t("companyOnly.description")}
      />
    );
  }

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader
          as="h1"
          title={t("title")}
          description={t("description")}
        />
      </AccountSurface>
      <QuickOrderForm companyId={companyId ?? null} />
    </div>
  );
}
