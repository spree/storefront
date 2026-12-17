import { CountryCode, CurrencyCode, LocaleCode } from "@spree/sdk";

/**
 * A country as it appears in the storefront URL and the `spree_country`
 * cookie: its ISO 3166-1 alpha-2 code in lower case (`/us/en`). Convert it
 * with `toCountryCode` before sending it to the Store API or comparing it with
 * a `Country.iso`.
 */
export type RouteCountry = Lowercase<CountryCode>;

const COUNTRY_CODES = new Set<string>(Object.values(CountryCode));
const CURRENCY_CODES = new Set<string>(Object.values(CurrencyCode));
const LOCALE_CODES = new Set<string>(Object.values(LocaleCode));

/** Read a country code in any case (`us`, `US`) as a `CountryCode`. */
export function toCountryCode(value: unknown): CountryCode | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return COUNTRY_CODES.has(code) ? (code as CountryCode) : undefined;
}

/** Read a country code in any case as the lower-case form the URL uses. */
export function toRouteCountry(value: unknown): RouteCountry | undefined {
  return toCountryCode(value)?.toLowerCase() as RouteCountry | undefined;
}

/** Read a currency code in any case (`eur`, `EUR`) as a `CurrencyCode`. */
export function toCurrencyCode(value: unknown): CurrencyCode | undefined {
  if (typeof value !== "string") return undefined;
  const code = value.trim().toUpperCase();
  return CURRENCY_CODES.has(code) ? (code as CurrencyCode) : undefined;
}

/** Whether a value is one of the locale codes the Store API accepts. */
export function isLocaleCode(value: unknown): value is LocaleCode {
  return typeof value === "string" && LOCALE_CODES.has(value);
}

/** The `CountryCode` for a country read from the URL. */
export function countryCodeOf(country: RouteCountry): CountryCode {
  return country.toUpperCase() as Uppercase<RouteCountry>;
}

/** A `CountryCode` as the URL spells it. */
export function routeCountryOf(code: CountryCode): RouteCountry {
  return code.toLowerCase() as RouteCountry;
}

/**
 * The Store API's locale options for a page's country and language. The keys
 * are in `getLocaleOptions()`'s order: `"use cache"` keys on the serialized
 * arguments, so a Markdown route only shares a page's cache entry when its
 * options match key for key.
 */
export function storeApiOptions({
  country,
  locale,
}: {
  country: RouteCountry;
  locale: LocaleCode;
}): { locale: LocaleCode; country: CountryCode } {
  return { locale, country: countryCodeOf(country) };
}
