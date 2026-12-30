import { connection } from "next/server";
import { Suspense } from "react";
import { ConfirmEmail } from "@/components/company/ConfirmEmail";
import { hasCompanyDraft } from "@/lib/spree";

interface ConfirmEmailPageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default function ConfirmEmailPage(props: ConfirmEmailPageProps) {
  // A screen tall, so the footer stays below the fold until the page shows.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ConfirmEmailPageContent {...props} />
    </Suspense>
  );
}

/** Never confirms here: a mail scanner that opens the link renders this too. */
async function ConfirmEmailPageContent({
  searchParams,
}: ConfirmEmailPageProps) {
  await connection();
  const { token } = await searchParams;
  return (
    <ConfirmEmail
      token={(Array.isArray(token) ? token[0] : token) ?? ""}
      companyNext={await hasCompanyDraft()}
    />
  );
}
