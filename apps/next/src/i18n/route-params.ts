import { notFound } from "next/navigation";
import { resolveSupportedLocale, type SupportedLocale } from "@/i18n/locales";
import { type RouteCountry, toRouteCountry } from "@/lib/codes";

type RouteParams<T> = Omit<T, "country" | "locale"> & {
  locale: SupportedLocale;
} & (T extends { country: string } ? { country: RouteCountry } : unknown);

/**
 * Narrow a page's `[country]` and `[locale]` segments to the codes they hold.
 * The middleware redirects any other pair before a page renders, so a value
 * that fails here is a request that bypassed it, and gets a 404.
 */
export function routeParams<T extends { locale: string; country?: string }>(
  params: T,
): RouteParams<T> {
  const locale = resolveSupportedLocale(params.locale);
  if (!locale) notFound();
  if (params.country === undefined) {
    return { ...params, locale } as RouteParams<T>;
  }
  const country = toRouteCountry(params.country);
  if (!country) notFound();
  return { ...params, country, locale } as RouteParams<T>;
}
