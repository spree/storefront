import type { LocaleCode, Market } from "@spree/sdk";
import {
  buildLocalizedAlternates as buildAlternatesForCluster,
  type HreflangCluster,
  hreflangTargetKey,
  type LocalizedAlternates,
  type LocalizedResourcePath,
} from "@spree/storefront/seo";
import { unstable_rethrow } from "next/navigation";
import {
  resolveRenderableLocale,
  resolveSupportedLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import {
  getDefaultMarketLocaleTarget,
  getMarketDefaultLocale,
  getMarketLocaleTargets,
  type MarketLocaleTarget,
} from "@/i18n/markets";
import type { RouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { getDefaultCountry, getDefaultLocale } from "@/lib/store";

export {
  type LocalizedAlternates,
  type LocalizedResourcePath,
  localizedPageUrl,
  translationFingerprint,
} from "@spree/storefront/seo";

interface BuildHreflangLanguagesParams {
  storeUrl: string;
  country: RouteCountry;
  locale: LocaleCode;
  path: string;
  currentResourceFingerprint?: string;
  resolvePath?: (
    target: MarketLocaleTarget,
  ) => Promise<LocalizedResourcePath | null | undefined>;
}

/**
 * The store's default route, which `x-default` points to: the configured
 * default country and locale when a Market serves them, else the default
 * Market's route, else the first route any Market serves.
 */
export function getXDefaultTarget(
  markets: Market[],
  targets: MarketLocaleTarget[] = getMarketLocaleTargets(markets),
): MarketLocaleTarget | undefined {
  const configuredCountry = getDefaultCountry();
  const configuredLocale = resolveSupportedLocale(getDefaultLocale());
  const configuredTarget = configuredLocale
    ? targets.find(
        (target) =>
          target.country === configuredCountry &&
          target.locale === configuredLocale,
      )
    : undefined;
  const marketDefaultTarget = getDefaultMarketLocaleTarget(markets);
  return (
    configuredTarget ??
    (marketDefaultTarget
      ? targets.find(
          (target) =>
            hreflangTargetKey(target) ===
            hreflangTargetKey(marketDefaultTarget),
        )
      : undefined) ??
    targets[0]
  );
}

/**
 * The routes of every Market this storefront serves, in the languages it has
 * messages for, around the page's own route. Undefined when no Market serves
 * that route.
 */
function getStoreHreflangCluster(
  markets: Market[],
  country: RouteCountry,
  locale: SupportedLocale,
): HreflangCluster<MarketLocaleTarget> | undefined {
  const targets = getMarketLocaleTargets(markets);
  const normalizedCountry = country.toLowerCase();
  const current = targets.find(
    (target) =>
      target.country === normalizedCountry && target.locale === locale,
  );
  if (!current) return undefined;

  const xDefault = getXDefaultTarget(markets, targets);
  if (!xDefault) return undefined;

  const defaultMarket = markets.find((market) => market.default) ?? markets[0];
  const contentDefaultLocale = resolveRenderableLocale(
    defaultMarket?.default_locale,
  );
  const marketDefaultLocales = new Map<string, SupportedLocale>();
  for (const market of markets) {
    const marketDefaultLocale = getMarketDefaultLocale(market);
    if (marketDefaultLocale) {
      marketDefaultLocales.set(market.id, marketDefaultLocale);
    }
  }

  return {
    targets,
    current,
    xDefault,
    contentDefaultLocale,
    marketDefaultLocales,
  };
}

/**
 * A page's canonical URL and hreflang links across every Market served by
 * this storefront (see `buildLocalizedAlternates` in `@spree/storefront/seo`),
 * from the cached Markets list. During a Store API outage the page links to
 * itself only.
 */
export async function buildLocalizedAlternates({
  country,
  locale,
  ...params
}: BuildHreflangLanguagesParams): Promise<LocalizedAlternates> {
  const currentLocale = resolveSupportedLocale(locale);
  let cluster: HreflangCluster<MarketLocaleTarget> | undefined;

  try {
    const { data: markets } = await getStorefrontMarkets();
    if (currentLocale) {
      cluster = getStoreHreflangCluster(markets, country, currentLocale);
    }
  } catch (error) {
    unstable_rethrow(error);
    // Keep self-referencing metadata available during Store API outages.
  }

  return buildAlternatesForCluster({
    ...params,
    country,
    locale,
    hreflangLocale: currentLocale,
    cluster,
    onResolveError: unstable_rethrow,
  });
}

export async function buildHreflangLanguages(
  params: BuildHreflangLanguagesParams,
): Promise<Record<string, string>> {
  return (await buildLocalizedAlternates(params)).languages;
}
