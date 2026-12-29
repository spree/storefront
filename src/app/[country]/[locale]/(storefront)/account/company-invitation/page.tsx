import { connection } from "next/server";
import { Suspense } from "react";
import { CompanyInvitation } from "@/components/company/CompanyInvitation";
import { routeParams } from "@/i18n/route-params";
import { getCompanyInvitation } from "@/lib/data/companies";
import { getRegistrationFields } from "@/lib/data/customer";

interface CompanyInvitationPageProps {
  params: Promise<{ country: string; locale: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}

export default function CompanyInvitationPage(
  props: CompanyInvitationPageProps,
) {
  // A screen tall, so the footer stays below the fold until the page shows.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <CompanyInvitationPageContent {...props} />
    </Suspense>
  );
}

async function CompanyInvitationPageContent({
  params,
  searchParams,
}: CompanyInvitationPageProps) {
  await connection();
  const [{ country }, { token: tokenParam }] = await Promise.all([
    params.then(routeParams),
    searchParams,
  ]);
  const token = (Array.isArray(tokenParam) ? tokenParam[0] : tokenParam) ?? "";
  const [lookup, customFields] = await Promise.all([
    token
      ? getCompanyInvitation(token)
      : ({ found: false, reason: "invalid" } as const),
    getRegistrationFields(),
  ]);

  return (
    <CompanyInvitation
      token={token}
      lookup={lookup}
      country={country}
      customFields={customFields}
    />
  );
}
