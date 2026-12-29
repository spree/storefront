import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { routeParams } from "@/i18n/route-params";
import {
  COMPANY_REGISTRATION_PATH,
  companyPath,
  companyTree,
} from "@/lib/companies";
import { getCompanyStanding } from "@/lib/data/companies";

interface CompanyIndexPageProps {
  params: Promise<{ country: string; locale: string }>;
}

/**
 * Opens the customer's first company; its page leads to the others. Without
 * one it opens registration, which says so when the store takes none.
 */
export default async function CompanyIndexPage({
  params,
}: CompanyIndexPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const standing = await getCompanyStanding();
  if (!standing.success) {
    return <CompanyProblem reason={standing.reason} locale={locale} />;
  }

  const [first] = companyTree(standing.data.companies);
  redirect(
    first
      ? companyPath(basePath, first.company.id)
      : `${basePath}${COMPANY_REGISTRATION_PATH}`,
  );
}
