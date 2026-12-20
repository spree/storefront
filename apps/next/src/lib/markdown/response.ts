import type { LocaleCode } from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import {
  markdownNotFoundBody,
  markdownResponseHeaders,
  markdownUnavailableBody,
} from "@spree/storefront/markdown";
import { buildCanonicalUrl } from "@spree/storefront/seo";
import { resolveSupportedLocale } from "@/i18n/locales";
import { findMarketForCountry, isLocaleEnabledForMarket } from "@/i18n/markets";
import { type RouteCountry, toRouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import {
  currentRequestHeaders,
  logAgentRequest,
  markdownPathOf,
  markdownViaOf,
} from "@/lib/markdown/traffic";
import { isUnsafePathSegment } from "@/lib/spree/path-segment";
import { getStoreUrl } from "@/lib/store";

export {
  AGENT_DOCUMENT_CACHE_CONTROL,
  MARKDOWN_CONTENT_TYPE,
  MARKDOWN_RETRY_AFTER_SECONDS,
} from "@spree/storefront/markdown";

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
  if (segments.some(isUnsafePathSegment)) return null;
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
 * `Cache-Control` follows the status and how the request arrived (see
 * `src/proxy.ts`), a 503 carries `Retry-After`, and each response writes one
 * agent traffic log line.
 */
export async function markdownResponse(
  body: string,
  { status = 200, canonicalUrl }: { status?: number; canonicalUrl?: string },
): Promise<Response> {
  const requestHeaders = await currentRequestHeaders();
  const via = requestHeaders ? markdownViaOf(requestHeaders) : "direct";

  const headers = markdownResponseHeaders({
    status,
    canonicalUrl,
    negotiated: via === "accept",
  });

  if (requestHeaders) {
    logAgentRequest({
      path: markdownPathOf(requestHeaders),
      status,
      via,
      userAgent: requestHeaders.get("user-agent"),
    });
  }
  return new Response(body, { status, headers });
}

export function markdownNotFound(what: string): Promise<Response> {
  return markdownResponse(markdownNotFoundBody(what), { status: 404 });
}

/**
 * The response when the Store API could not provide the record: 404 when it
 * says the record does not exist, and 503 for an outage or any other error,
 * so an agent retries later instead of treating the record as gone.
 */
export function markdownErrorResponse(
  error: unknown,
  what: string,
): Promise<Response> {
  if (error instanceof SpreeError && error.status === 404) {
    return markdownNotFound(what);
  }
  console.error(`Markdown ${what}: the Store API request failed.`, error);
  return markdownResponse(markdownUnavailableBody(what), { status: 503 });
}
