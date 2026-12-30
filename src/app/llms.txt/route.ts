import type { Market } from "@spree/sdk";
import { connection } from "next/server";
import { DEFAULT_LOCALE, resolveSupportedLocale } from "@/i18n/locales";
import {
  getMarketDefaultLocale,
  getMarketLocales,
  type MarketLocaleTarget,
} from "@/i18n/markets";
import { storeApiOptions } from "@/lib/codes";
import { getCategories } from "@/lib/data/categories";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { listPolicies } from "@/lib/data/policies";
import { getStore } from "@/lib/data/store";
import { isSignInRequired } from "@/lib/data/storefront-access";
import { buildLlmsTxt, type LlmsTxtMarket } from "@/lib/llms-txt";
import { AGENT_DOCUMENT_CACHE_CONTROL } from "@/lib/markdown/response";
import { currentRequestHeaders, logAgentRequest } from "@/lib/markdown/traffic";
import { getXDefaultTarget } from "@/lib/metadata/alternates";
import { buildCanonicalUrl } from "@/lib/seo";
import { isMarketplaceEnabled } from "@/lib/spree";
import { getDefaultCountry, getDefaultLocale, getStoreUrl } from "@/lib/store";
import { generateSitemaps } from "../sitemap";

/**
 * Every market but the one at `target`, linked to its home page in its first
 * country and default language. A market the storefront cannot route to (no
 * countries, or no language it renders) is left out.
 */
function otherMarkets(
  markets: Market[],
  target: Pick<MarketLocaleTarget, "country"> & { marketId?: string },
  linkFor: (path: string) => string,
): LlmsTxtMarket[] {
  return markets.flatMap((market) => {
    const countries = (market.countries ?? []).map((country) => country.iso);
    const locale = getMarketDefaultLocale(market);
    const covered = target.marketId
      ? market.id === target.marketId
      : countries.some((iso) => iso.toLowerCase() === target.country);
    if (covered || countries.length === 0 || !locale) return [];
    return [
      {
        name: market.name,
        homeUrl: linkFor(`/${countries[0].toLowerCase()}/${locale}`),
        countries,
        locales: getMarketLocales(market),
        currency: market.currency,
      },
    ];
  });
}

function logAndSkip<T>(what: string, fallback: T): (error: unknown) => T {
  return (error) => {
    console.error(`llms.txt: skipping ${what}.`, error);
    return fallback;
  };
}

/**
 * `/llms.txt` for AI agents: the store's name and description, and links to
 * its main pages in the default market. Rendered per request like the
 * sitemap; the Store API data behind it is cached. Each part the API cannot
 * provide is left out, so the file stays valid during an outage.
 */
export async function GET(): Promise<Response> {
  await connection();

  const markets = await getStorefrontMarkets()
    .then((res) => res.data)
    .catch(logAndSkip("markets", []));
  const target = getXDefaultTarget(markets) ?? {
    country: getDefaultCountry(),
    locale: resolveSupportedLocale(getDefaultLocale()) ?? DEFAULT_LOCALE,
  };
  const options = storeApiOptions(target);
  const storeUrl = getStoreUrl();
  const homePath = `/${target.country}/${target.locale}`;
  const linkFor = (path: string) =>
    storeUrl ? buildCanonicalUrl(storeUrl, path) : path;
  const homeUrl = linkFor(homePath);

  const signInRequired = await isSignInRequired();
  const [store, categories, policies, sitemaps] = await Promise.all([
    getStore(target.locale),
    // The root categories the storefront's footer links to, up to the Store
    // API's page maximum of 100.
    signInRequired
      ? []
      : getCategories(
          { depth_eq: 0, limit: 100, fields: ["name", "permalink"] },
          options,
        )
          .then((res) => res.data)
          .catch(logAndSkip("categories", [])),
    signInRequired
      ? []
      : listPolicies(options).catch(logAndSkip("policies", [])),
    storeUrl && !signInRequired ? generateSitemaps() : [],
  ]);

  const body = buildLlmsTxt({
    store,
    homeUrl,
    signInRequired,
    marketplace: isMarketplaceEnabled(),
    categories,
    policies,
    otherMarkets: otherMarkets(markets, target, linkFor),
    // Without a store URL the sitemap is empty, and robots.txt omits it too.
    sitemapUrls: sitemaps.map(({ id }) =>
      buildCanonicalUrl(storeUrl ?? "", `/sitemap/${id}.xml`),
    ),
  });

  const requestHeaders = await currentRequestHeaders();
  if (requestHeaders) {
    logAgentRequest({
      path: "/llms.txt",
      status: 200,
      via: "llms-txt",
      userAgent: requestHeaders.get("user-agent"),
    });
  }
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": AGENT_DOCUMENT_CACHE_CONTROL,
    },
  });
}
