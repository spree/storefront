import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { RegisterCompany } from "@/components/company/RegisterCompany";
import { RegistrationClosed } from "@/components/company/RegistrationClosed";
import { routeParams } from "@/i18n/route-params";
import { canRegisterCompany } from "@/lib/companies";
import {
  getCompanyFields,
  getCompanyMemberships,
  getTaxNumberKinds,
} from "@/lib/data/companies";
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
  const [memberships, open, customFields, taxNumberKinds] = await Promise.all([
    getCompanyMemberships(),
    // Null when the store can't be asked, which must not read as "no".
    isCompanyRegistrationOpen().catch(() => null),
    getCompanyFields(),
    getTaxNumberKinds(),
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
      taxNumberKinds={taxNumberKinds}
    />
  );
}
