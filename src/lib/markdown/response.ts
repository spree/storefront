import type { LocaleCode } from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { resolveSupportedLocale } from "@/i18n/locales";
import { findMarketForCountry, isLocaleEnabledForMarket } from "@/i18n/markets";
import { type RouteCountry, toRouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { buildCanonicalUrl } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";

export const MARKDOWN_CONTENT_TYPE = "text/markdown; charset=utf-8";

export interface MarkdownMarket {
  country: RouteCountry;
  locale: LocaleCode;
  /** Turns a storefront path such as `/products/tee` into a URL in this market. */
  urlFor: (path: string) => string;
}

/**
 * The country and language of a Markdown URL, as the HTML page reads them.
 * Null for a country no Market serves or a language that Market does not
 * offer (where the page's layout redirects), and for a slug or permalink
 * segment that would change the Store API path (the SDK does not encode it).
 * Reads the same cached Markets list as the layout; throws when it fails.
 */
export async function resolveMarkdownMarket(
  rawCountry: string,
  locale: string,
  segments: string[],
): Promise<MarkdownMarket | null> {
  const supportedLocale = resolveSupportedLocale(locale);
  const country = toRouteCountry(rawCountry);
  if (!supportedLocale || !country) return null;
  // A URL parser reads `%2e` as a dot, so `%2e%2e` (from a doubly encoded
  // request path) is a parent-directory segment too.
  if (segments.some((s) => /^(?:\.|%2e){1,2}$/i.test(s) || /[/\\?#]/.test(s))) {
    return null;
  }
  const { data: markets } = await getStorefrontMarkets();
  const market = findMarketForCountry(markets, country);
  if (!market || !isLocaleEnabledForMarket(market, supportedLocale)) {
    return null;
  }

  const basePath = `/${country}/${supportedLocale}`;
  const storeUrl = getStoreUrl();
  return {
    country,
    locale: supportedLocale,
    // Without a configured store URL, links stay relative, as in llms.txt.
    urlFor: (path) =>
      storeUrl
        ? buildCanonicalUrl(storeUrl, `${basePath}${path}`)
        : `${basePath}${path}`,
  };
}

/**
 * A Markdown document. The `Link` header names the HTML page as canonical,
 * so search engines do not index the Markdown as a duplicate.
 */
export function markdownResponse(
  body: string,
  { status = 200, canonicalUrl }: { status?: number; canonicalUrl?: string },
): Response {
  const headers = new Headers({ "Content-Type": MARKDOWN_CONTENT_TYPE });
  if (canonicalUrl) {
    headers.set("Link", `<${encodeURI(canonicalUrl)}>; rel="canonical"`);
  }
  return new Response(body, { status, headers });
}

export function markdownNotFound(what: string): Response {
  return markdownResponse(
    `# Not found\n\nThere is no ${what} at this address.\n`,
    { status: 404 },
  );
}

/**
 * The response when the Store API could not provide the record: 404 when it
 * says the record does not exist, and 503 for an outage or any other error,
 * so an agent retries later instead of treating the record as gone.
 */
export function markdownErrorResponse(error: unknown, what: string): Response {
  if (error instanceof SpreeError && error.status === 404) {
    return markdownNotFound(what);
  }
  console.error(`Markdown ${what}: the Store API request failed.`, error);
  return markdownResponse(
    `# Temporarily unavailable\n\nThe ${what} could not be loaded. Try again in a few minutes.\n`,
    { status: 503 },
  );
}
