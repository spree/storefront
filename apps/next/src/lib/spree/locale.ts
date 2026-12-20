import type { CountryCode, LocaleCode } from "@spree/sdk";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { isLocaleCode, toCountryCode } from "@/lib/codes";
import { getConfig } from "./config";

const DEFAULT_COUNTRY_COOKIE = "spree_country";
const DEFAULT_LOCALE_COOKIE = "spree_locale";

/**
 * Read locale/country from cookies (set by middleware) as Store API codes.
 * Falls back to config defaults.
 */
export async function getLocaleOptions(): Promise<{
  locale?: LocaleCode;
  country?: CountryCode;
}> {
  const config = getConfig();

  try {
    const cookieStore = await cookies();

    const country = cookieStore.get(
      config.countryCookieName ?? DEFAULT_COUNTRY_COOKIE,
    )?.value;
    const locale = cookieStore.get(
      config.localeCookieName ?? DEFAULT_LOCALE_COOKIE,
    )?.value;

    // The cookies hold the URL's segments: a lower-case country (`us`) and
    // a locale. Send the Store API the codes it lists.
    return {
      locale: isLocaleCode(locale) ? locale : config.defaultLocale,
      country: toCountryCode(country) ?? config.defaultCountry,
    };
  } catch (error) {
    // A prerender's hanging cookies() rejects when the prerender ends: let it
    // through rather than carry on with defaults. cookies() outside a request
    // (build-time callers) throws a plain error and gets the config defaults.
    unstable_rethrow(error);
    return {
      locale: config.defaultLocale,
      country: config.defaultCountry,
    };
  }
}
