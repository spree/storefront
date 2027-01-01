import type {
  CountryCode,
  FulfillmentStatus,
  LocaleCode,
  OrderFulfillmentStatus,
  OrderPaymentStatus,
} from "@spree/sdk";

/**
 * Payment statuses from Spree 5.6. Orders saved before 6.0 can still carry
 * them until they are next updated, although the API types the field as
 * `OrderPaymentStatus`.
 */
type LegacyOrderPaymentStatus =
  | "balance_due"
  | "credit_owed"
  | "pending"
  | "failed"
  | "void";

/**
 * Pass `timeZone: "UTC"` for a calendar date with no time (`2026-11-02`),
 * which `Date` reads as midnight UTC: in any other zone it can show the day
 * before.
 */
export function formatDate(
  dateString: string | null,
  fallback = "-",
  locale = "en-US",
  timeZone?: string,
): string {
  if (!dateString) return fallback;
  return new Date(dateString).toLocaleDateString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone,
  });
}

/**
 * The locale to write dates in for a country: the language alone would write
 * every English date month first.
 */
export function dateLocale(locale: string, country: string): string {
  return new Intl.Locale(locale).region
    ? locale
    : `${locale}-${country.toUpperCase()}`;
}

export function formatDateTime(
  dateString: string | null,
  locale = "en-US",
): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * A payment or fulfillment status, translated under the "orders" namespace.
 * A status without a translation, such as one an extension adds, reads as
 * its own words ("in_production" → "in production").
 */
export function getStatusLabel(
  status:
    | OrderPaymentStatus
    | OrderFulfillmentStatus
    | FulfillmentStatus
    | null,
  t: { (key: string): string; has(key: string): boolean },
): string {
  if (!status) return t("notAvailable");
  // Map API statuses like "partially_paid" to translation keys like "partiallyPaid"
  const key = status.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  return t.has(key) ? t(key) : status.replace(/_/g, " ");
}

// Orders saved before Spree 6.0 can carry the 5.6 values (balance_due,
// credit_owed, pending, void, ready, shipped) until they are next updated, so those are mapped too.
export function getPaymentStatusColor(
  status: OrderPaymentStatus | LegacyOrderPaymentStatus | null,
): string {
  switch (status) {
    case "paid":
      return "bg-green-100 text-green-800";
    case "none":
    case "authorized":
    case "partially_paid":
    case "overcharged":
    case "balance_due":
    case "credit_owed":
    case "pending":
      return "bg-yellow-100 text-yellow-800";
    case "partially_refunded":
    case "refunded":
      return "bg-blue-100 text-blue-800";
    case "voided":
    case "failed":
    case "void":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

export function getFulfillmentStatusColor(
  status: OrderFulfillmentStatus | FulfillmentStatus | null,
): string {
  switch (status) {
    case "fulfilled":
    case "delivered":
    case "shipped":
      return "bg-green-100 text-green-800";
    case "unfulfilled":
    case "backorder":
    case "pending":
    case "ready":
      return "bg-yellow-100 text-yellow-800";
    case "partial":
      return "bg-blue-100 text-blue-800";
    case "canceled":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}

const regionNames = new Map<string, Intl.DisplayNames | null>();

function regionNamesFor(locale: LocaleCode): Intl.DisplayNames | null {
  if (!regionNames.has(locale)) {
    try {
      regionNames.set(
        locale,
        new Intl.DisplayNames([locale], { type: "region" }),
      );
    } catch {
      regionNames.set(locale, null);
    }
  }
  return regionNames.get(locale) ?? null;
}

/** A country's name in the reader's language, from its ISO 3166-1 code. */
export function countryName(iso: CountryCode, locale: LocaleCode): string {
  return regionNamesFor(locale)?.of(iso) ?? iso;
}

/** Countries sorted by their name in the reader's language. */
export function sortByCountryName<T extends { iso: CountryCode }>(
  countries: T[],
  locale: LocaleCode,
): T[] {
  const collator = new Intl.Collator(locale);
  return countries
    .map((country) => ({ country, name: countryName(country.iso, locale) }))
    .sort((a, b) => collator.compare(a.name, b.name))
    .map(({ country }) => country);
}
