import { connection } from "next/server";
import { Suspense } from "react";
import { routeParams } from "@/i18n/route-params";
import { getRegistrationFields } from "@/lib/data/customer";
import { WholesaleApplyForm } from "./WholesaleApplyForm";

interface WholesaleApplyPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default function WholesaleApplyPage(props: WholesaleApplyPageProps) {
  // A screen tall, so the footer stays below the fold until the form shows.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <WholesaleApplyPageContent {...props} />
    </Suspense>
  );
}

async function WholesaleApplyPageContent({ params }: WholesaleApplyPageProps) {
  await connection();
  const { country } = routeParams(await params);

  return (
    <WholesaleApplyForm
      country={country}
      customFields={await getRegistrationFields()}
    />
  );
}
