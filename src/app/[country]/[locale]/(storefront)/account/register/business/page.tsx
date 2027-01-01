import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BusinessRegistration } from "@/components/company/BusinessRegistration";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { RegistrationClosed } from "@/components/company/RegistrationClosed";
import { routeParams } from "@/i18n/route-params";
import { getCompanyFields, getTaxNumberKinds } from "@/lib/data/companies";
import { getRegistrationFields } from "@/lib/data/customer";
import { isCompanyRegistrationOpen } from "@/lib/data/store";
import { generateBusinessRegistrationMetadata } from "@/lib/metadata/business-registration";
import { getAccessToken, getRefreshToken } from "@/lib/spree";

interface BusinessRegistrationPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export async function generateMetadata({
  params,
}: BusinessRegistrationPageProps): Promise<Metadata> {
  return generateBusinessRegistrationMetadata(routeParams(await params));
}

export default function BusinessRegistrationPage(
  props: BusinessRegistrationPageProps,
) {
  // A screen tall, so the footer stays below the fold until the form shows.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <BusinessRegistrationPageContent {...props} />
    </Suspense>
  );
}

async function BusinessRegistrationPageContent({
  params,
}: BusinessRegistrationPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const [
    open,
    customerFields,
    companyFields,
    taxNumberKinds,
    accessToken,
    refreshToken,
  ] = await Promise.all([
    // Null when the store can't be asked, which must not read as "no".
    isCompanyRegistrationOpen().catch(() => null),
    getRegistrationFields(),
    getCompanyFields(),
    getTaxNumberKinds(),
    getAccessToken(),
    getRefreshToken(),
  ]);

  // The form decides who sees what: this renders again as soon as it has
  // signed the buyer in, while their company is still being registered.
  return (
    <BusinessRegistration
      basePath={basePath}
      country={country}
      customerFields={customerFields}
      companyFields={companyFields}
      taxNumberKinds={taxNumberKinds}
      hasSession={Boolean(accessToken || refreshToken)}
      unavailable={
        open ? null : (
          <div className="mx-auto w-full max-w-304 px-4 py-8 sm:px-6 sm:py-12">
            {open === null ? (
              <CompanyProblem reason="error" locale={locale} />
            ) : (
              <RegistrationClosed basePath={basePath} locale={locale} />
            )}
          </div>
        )
      }
    />
  );
}
