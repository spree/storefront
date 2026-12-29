import { connection } from "next/server";
import { CompanyAddresses } from "@/components/company/CompanyAddresses";
import { CompanyFrame } from "@/components/company/CompanyFrame";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { routeParams } from "@/i18n/route-params";
import { getCompanyAddresses, getCompanyStanding } from "@/lib/data/companies";
import { getMarketCountries, resolveMarket } from "@/lib/data/markets";

interface CompanyAddressesPageProps {
  params: Promise<{ country: string; locale: string; companyId: string }>;
}

export default async function CompanyAddressesPage({
  params,
}: CompanyAddressesPageProps) {
  await connection();
  const { country, locale, companyId } = routeParams(await params);
  const [standing, addresses, countries] = await Promise.all([
    getCompanyStanding(),
    getCompanyAddresses(companyId),
    resolveMarket(country)
      .then((market) => (market ? getMarketCountries(market.id) : null))
      .catch(() => null),
  ]);

  return (
    <CompanyFrame
      standing={standing}
      companyId={companyId}
      section="addresses"
      basePath={`/${country}/${locale}`}
      locale={locale}
    >
      {(company) =>
        addresses.success ? (
          <CompanyAddresses
            // Each company starts from its own book.
            key={company.id}
            company={company}
            addresses={addresses.data}
            countries={countries?.data ?? []}
          />
        ) : (
          <CompanyProblem reason={addresses.reason} locale={locale} />
        )
      }
    </CompanyFrame>
  );
}
