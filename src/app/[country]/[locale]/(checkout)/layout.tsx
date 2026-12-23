import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { DemoNotice } from "@/components/layout/DemoNotice";
import { routeParams } from "@/i18n/route-params";
import type { RouteCountry } from "@/lib/codes";
import { getPolicyLinks } from "@/lib/data/policy-links";
import { isDemoStore } from "@/lib/spree";
import { CheckoutShell } from "./CheckoutShell";

interface CheckoutLayoutProps {
  children: ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

interface CheckoutPolicyLinksProps {
  basePath: string;
  country: RouteCountry;
  locale: LocaleCode;
}

/** The store's published policies, opened in a new tab to keep checkout. */
export async function CheckoutPolicyLinks({
  basePath,
  country,
  locale,
}: CheckoutPolicyLinksProps) {
  const policies = await getPolicyLinks(country, locale);

  return policies.map((policy) => (
    <span key={policy.id}>
      <Link
        href={`${basePath}/policies/${encodeURIComponent(policy.slug)}`}
        target="_blank"
        className="text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {policy.name}
      </Link>
    </span>
  ));
}

export default async function CheckoutLayout({
  children,
  params,
}: CheckoutLayoutProps) {
  const { country, locale } = routeParams(await params);

  const checkout = (
    <CheckoutShell
      policyLinks={
        <Suspense fallback={null}>
          <CheckoutPolicyLinks
            basePath={`/${country}/${locale}`}
            country={country}
            locale={locale}
          />
        </Suspense>
      }
    >
      {children}
    </CheckoutShell>
  );

  if (!isDemoStore()) return checkout;

  return (
    <>
      <DemoNotice locale={locale} />
      {checkout}
    </>
  );
}
