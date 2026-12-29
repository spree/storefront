import { connection } from "next/server";
import { Suspense } from "react";
import { routeParams } from "@/i18n/route-params";
import { getRegistrationFields } from "@/lib/data/customer";
import { getStore } from "@/lib/data/store";
import { RegisterForm } from "./RegisterForm";

interface RegisterPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default function RegisterPage(props: RegisterPageProps) {
  // A screen tall, so the footer stays below the fold until the form shows.
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <RegisterPageContent {...props} />
    </Suspense>
  );
}

async function RegisterPageContent({ params }: RegisterPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const [customFields, store] = await Promise.all([
    getRegistrationFields(),
    getStore(locale),
  ]);

  return (
    <RegisterForm
      country={country}
      customFields={customFields}
      companyRegistration={store.company_registration}
    />
  );
}
