import type { LocaleCode } from "@spree/sdk";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { RouteCountry } from "@/lib/codes";
import { BUSINESS_REGISTRATION_PATH } from "@/lib/companies";
import { getStore } from "@/lib/data/store";
import { buildLocalizedAlternates } from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

/**
 * Unlike the rest of the account, the page where businesses register is for
 * search engines too, as long as the store takes registrations.
 */
export async function generateBusinessRegistrationMetadata({
  country,
  locale,
}: {
  country: RouteCountry;
  locale: LocaleCode;
}): Promise<Metadata> {
  const [t, tc, store] = await Promise.all([
    getTranslations({
      locale: locale as Locale,
      namespace: "businessRegistration",
    }),
    getTranslations({
      locale: locale as Locale,
      namespace: "company.register",
    }),
    getStore(locale),
  ]);
  const title = tc("title");
  if (!store.company_registration) {
    return { title, robots: { index: false } };
  }

  const description = t("metaDescription", { store: store.name });
  const storeUrl = getStoreUrl();
  const alternates = storeUrl
    ? await buildLocalizedAlternates({
        storeUrl,
        country,
        locale,
        path: BUSINESS_REGISTRATION_PATH,
      })
    : undefined;

  return {
    title,
    description,
    ...(alternates && { alternates }),
    openGraph: {
      title,
      description,
      ...(alternates && { url: alternates.canonical }),
      type: "website",
    },
  };
}
