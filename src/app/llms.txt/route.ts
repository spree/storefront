import { connection } from "next/server";
import { DEFAULT_LOCALE, resolveSupportedLocale } from "@/i18n/locales";
import { getCategories } from "@/lib/data/categories";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { listPolicies } from "@/lib/data/policies";
import { getStore } from "@/lib/data/store";
import { buildLlmsTxt } from "@/lib/llms-txt";
import { AGENT_DOCUMENT_CACHE_CONTROL } from "@/lib/markdown/response";
import { currentRequestHeaders, logAgentRequest } from "@/lib/markdown/traffic";
import { getXDefaultTarget } from "@/lib/metadata/alternates";
import { buildCanonicalUrl } from "@/lib/seo";
import { isMarketplaceEnabled } from "@/lib/spree";
import { getDefaultCountry, getDefaultLocale, getStoreUrl } from "@/lib/store";
import { generateSitemaps } from "../sitemap";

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
  const options = { country: target.country, locale: target.locale };
  const storeUrl = getStoreUrl();
  const homePath = `/${target.country}/${target.locale}`;
  const homeUrl = storeUrl ? buildCanonicalUrl(storeUrl, homePath) : homePath;

  const [store, categories, policies, sitemaps] = await Promise.all([
    getStore(target.locale),
    // The root categories the storefront's footer links to, up to the Store
    // API's page maximum of 100.
    getCategories(
      { depth_eq: 0, limit: 100, fields: ["name", "permalink"] },
      options,
    )
      .then((res) => res.data)
      .catch(logAndSkip("categories", [])),
    listPolicies(options).catch(logAndSkip("policies", [])),
    storeUrl ? generateSitemaps() : [],
  ]);

  const body = buildLlmsTxt({
    store,
    homeUrl,
    marketplace: isMarketplaceEnabled(),
    categories,
    policies,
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
