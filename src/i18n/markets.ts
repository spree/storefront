import type { Market } from "@spree/sdk";
import {
  DEFAULT_LOCALE,
  resolveRenderableLocale,
  resolveSupportedLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import { type RouteCountry, routeCountryOf } from "@/lib/codes";

export interface MarketLocaleTarget {
  marketId: string;
  country: RouteCountry;
  locale: SupportedLocale;
}

export function findMarketForCountry(
  markets: Market[],
  country: RouteCountry,
): Market | undefined {
  const normalizedCountry = country.toLowerCase();
  return markets.find((market) =>
    market.countries?.some(
      (candidate) => candidate.iso.toLowerCase() === normalizedCountry,
    ),
  );
}

/**
 * Return the storefront locales that render the Market's locales. A regional
 * Market locale without its own bundle uses its base language bundle, so a
 * Market set to en-GB is served at /{country}/en instead of having no route.
 */
export function getMarketLocales(market: Market): SupportedLocale[] {
  const locales: SupportedLocale[] = [];

  for (const candidate of [
    market.default_locale,
    ...(market.supported_locales ?? []),
  ]) {
    const locale = resolveRenderableLocale(candidate);
    if (locale && !locales.includes(locale)) locales.push(locale);
  }

  return locales;
}

export function isLocaleEnabledForMarket(
  market: Market,
  locale: string,
): boolean {
  const supportedLocale = resolveSupportedLocale(locale);
  return supportedLocale
    ? getMarketLocales(market).includes(supportedLocale)
    : false;
}

/** Resolve the Market's default locale only when the storefront can render it. */
export function getMarketDefaultLocale(
  market: Market,
): SupportedLocale | undefined {
  const locales = getMarketLocales(market);
  return resolveRenderableLocale(market.default_locale) ?? locales[0];
}

/**
 * Replace a Market's locales with the route locales the storefront serves them
 * at, so client-side region switching links straight to a renderable route
 * (en-GB → en) instead of one the middleware has to redirect.
 */
export function withRoutableLocales(market: Market): Market {
  const locales = getMarketLocales(market);
  if (locales.length === 0) return market;

  return {
    ...market,
    default_locale: getMarketDefaultLocale(market) ?? locales[0],
    supported_locales: locales,
  };
}

/** Build every valid country/locale route exposed by the configured Markets. */
export function getMarketLocaleTargets(
  markets: Market[],
): MarketLocaleTarget[] {
  const targets: MarketLocaleTarget[] = [];
  const seen = new Set<string>();

  for (const market of markets) {
    const locales = getMarketLocales(market);
    for (const country of market.countries ?? []) {
      const countryIso = routeCountryOf(country.iso);
      for (const locale of locales) {
        const key = `${countryIso}/${locale.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        targets.push({ marketId: market.id, country: countryIso, locale });
      }
    }
  }

  return targets;
}

/** Resolve the configured default storefront route. */
export function getDefaultMarketLocaleTarget(
  markets: Market[],
): MarketLocaleTarget | undefined {
  const defaultMarket = markets.find((market) => market.default) ?? markets[0];
  const iso = defaultMarket?.countries?.[0]?.iso;
  const country = iso && routeCountryOf(iso);
  if (!defaultMarket || !country) return undefined;

  const defaultLocale = getMarketDefaultLocale(defaultMarket) ?? DEFAULT_LOCALE;

  return { marketId: defaultMarket.id, country, locale: defaultLocale };
}
