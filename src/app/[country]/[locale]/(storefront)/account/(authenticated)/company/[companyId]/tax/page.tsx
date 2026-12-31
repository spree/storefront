import { connection } from "next/server";
import { CompanyFrame } from "@/components/company/CompanyFrame";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { ExemptionCertificates } from "@/components/company/ExemptionCertificates";
import { TaxNumbers } from "@/components/company/TaxNumbers";
import { routeParams } from "@/i18n/route-params";
import {
  getCompanyStanding,
  getCompanyTax,
  getTaxExemptionReasons,
  getTaxNumberKinds,
} from "@/lib/data/companies";
import { getCountries } from "@/lib/data/countries";
import { withFallback } from "@/lib/data/utils";

interface CompanyTaxPageProps {
  params: Promise<{ country: string; locale: string; companyId: string }>;
}

export default async function CompanyTaxPage({ params }: CompanyTaxPageProps) {
  await connection();
  const { country, locale, companyId } = routeParams(await params);
  const [standing, tax, kinds, reasons, countries] = await Promise.all([
    getCompanyStanding(),
    getCompanyTax(companyId),
    getTaxNumberKinds(),
    getTaxExemptionReasons(),
    withFallback(async () => (await getCountries()).data, []),
  ]);

  return (
    <CompanyFrame
      standing={standing}
      companyId={companyId}
      section="tax"
      basePath={`/${country}/${locale}`}
      locale={locale}
    >
      {(company) =>
        tax.success ? (
          <div key={company.id} className="space-y-6">
            <TaxNumbers
              company={company}
              numbers={tax.data.numbers}
              kinds={kinds}
              country={country}
            />
            <ExemptionCertificates
              company={company}
              certificates={tax.data.certificates}
              reasons={reasons}
              countries={countries}
              country={country}
            />
          </div>
        ) : (
          <CompanyProblem reason={tax.reason} locale={locale} />
        )
      }
    </CompanyFrame>
  );
}
