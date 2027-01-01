import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { Suspense } from "react";
import { ConsentPrompt } from "@/components/consent/ConsentPrompt";
import { consentCategories } from "@/lib/analytics/scripts";
import type { RouteCountry } from "@/lib/codes";
import { PRIVACY_POLICY_SLUG } from "@/lib/constants/policies";
import { getPolicyLinks } from "@/lib/data/policy-links";

interface CookieConsentProps {
  country: RouteCountry;
  locale: LocaleCode;
}

/** The store's privacy policy, when it has one published. */
export async function PrivacyPolicyLink({
  country,
  locale,
}: CookieConsentProps) {
  const policy = (await getPolicyLinks(country, locale)).find(
    ({ slug }) => slug === PRIVACY_POLICY_SLUG,
  );
  if (!policy) return null;

  return (
    <Link
      href={`/${country}/${locale}/policies/${policy.slug}`}
      // A new tab, so reading it doesn't leave checkout.
      target="_blank"
      className="text-foreground underline decoration-1 underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {policy.name}
    </Link>
  );
}

/**
 * The cookie banner, in a store with an analytics or marketing provider.
 * Render it before the page, so a keyboard reaches it first.
 */
export function CookieConsent({ country, locale }: CookieConsentProps) {
  const categories = consentCategories();
  if (categories.length === 0) return null;

  return (
    <ConsentPrompt
      categories={categories}
      privacyLink={
        <Suspense fallback={null}>
          <PrivacyPolicyLink country={country} locale={locale} />
        </Suspense>
      }
    />
  );
}
