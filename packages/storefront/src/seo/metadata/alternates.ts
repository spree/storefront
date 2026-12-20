import { buildCanonicalUrl, localizedPageUrl, withLocalePrefix } from "../url";

/** One country and language a Market serves, such as `us` and `en`. */
export interface HreflangTarget {
  marketId: string;
  /** Lowercase, as the URL spells it. */
  country: string;
  locale: string;
}

/** A resource's path and translated fields in one country and language. */
export interface LocalizedResourcePath {
  path: string;
  fingerprint: string;
}

export interface LocalizedAlternates {
  canonical: string;
  languages: Record<string, string>;
}

/**
 * Every country and language the storefront serves, read from its Markets:
 * the routes a page can have an alternate in.
 */
export interface HreflangCluster<T extends HreflangTarget = HreflangTarget> {
  targets: T[];
  /** The route of the page being rendered; one of `targets`. */
  current: T;
  /** The store's default route, which `x-default` points to. */
  xDefault: T;
  /**
   * The language the Store API falls back to for an untranslated field: the
   * default Market's default language, when the storefront renders it.
   */
  contentDefaultLocale?: string;
  /** Each Market's default language, by Market id. */
  marketDefaultLocales: ReadonlyMap<string, string>;
}

export interface LocalizedAlternatesParams<T extends HreflangTarget> {
  storeUrl: string;
  country: string;
  locale: string;
  path: string;
  /**
   * The page's language as an hreflang code, when the storefront supports
   * it. Without it, or without `cluster`, the page is its own only alternate.
   */
  hreflangLocale?: string;
  /** Null when the Markets could not be read: see `hreflangLocale`. */
  cluster?: HreflangCluster<T> | null;
  currentResourceFingerprint?: string;
  /** Looks the resource up in another country and language. */
  resolvePath?: (
    target: T,
  ) => Promise<LocalizedResourcePath | null | undefined>;
  /**
   * Called with an error `resolvePath` threw, before that alternate is left
   * out. A framework rethrows its own control-flow errors here.
   */
  onResolveError?: (error: unknown) => void;
}

/**
 * Produce a stable comparison value for fields translated by Spree/Mobility.
 * The Store API falls back to the Store default locale when a translation is
 * absent, so resource alternates are published only when their translated
 * fields differ from that fallback payload.
 */
export function translationFingerprint(...fields: unknown[]): string {
  return JSON.stringify(fields);
}

/** Return a canonical BCP 47 locale, accepting Rails-style underscores. */
function canonicalizeLocale(value: string | undefined): string | undefined {
  if (!value) return undefined;

  try {
    return Intl.getCanonicalLocales(value.trim().replaceAll("_", "-"))[0];
  } catch {
    return undefined;
  }
}

function normalizeHrefLang(
  target: HreflangTarget,
  includeCountry: boolean,
): string {
  const canonicalLocale = canonicalizeLocale(target.locale) ?? target.locale;
  if (!includeCountry) return canonicalLocale;

  try {
    const locale = new Intl.Locale(canonicalLocale);
    return [locale.language, locale.script, target.country.toUpperCase()]
      .filter(Boolean)
      .join("-");
  } catch {
    return `${canonicalLocale.split("-")[0].toLowerCase()}-${target.country.toUpperCase()}`;
  }
}

/**
 * Build a reciprocal hreflang cluster across every Market served by this
 * storefront. Multi-country stores use regional codes (for example en-US and
 * en-CA) to avoid duplicate language keys.
 *
 * Resource pages provide a stable-ID resolver and fingerprints of translated
 * fields. This prevents Spree's default-locale fallback from being mistaken
 * for a real translation. Resolver failures are omitted without failing all
 * metadata generation.
 */
export async function buildLocalizedAlternates<T extends HreflangTarget>({
  storeUrl,
  country,
  locale,
  path,
  hreflangLocale,
  cluster,
  currentResourceFingerprint,
  resolvePath,
  onResolveError,
}: LocalizedAlternatesParams<T>): Promise<LocalizedAlternates> {
  const currentUrl = localizedPageUrl(storeUrl, country, locale, path);

  if (!cluster || !hreflangLocale) {
    return {
      canonical: currentUrl,
      languages: {
        ...(hreflangLocale ? { [hreflangLocale]: currentUrl } : {}),
        "x-default": currentUrl,
      },
    };
  }

  const includeCountry =
    new Set(cluster.targets.map((target) => target.country)).size > 1;
  const currentTarget = cluster.current;
  const resolvedResources = new Map<
    string,
    Promise<LocalizedResourcePath | null | undefined>
  >();

  if (currentResourceFingerprint !== undefined) {
    resolvedResources.set(
      resourceKey(currentTarget),
      Promise.resolve({ path, fingerprint: currentResourceFingerprint }),
    );
  }

  const resolveLocalizedResource = (
    target: T,
  ): Promise<LocalizedResourcePath | null | undefined> => {
    if (!resolvePath) {
      return Promise.resolve({ path, fingerprint: "" });
    }

    const key = resourceKey(target);
    const cachedResource = resolvedResources.get(key);
    if (cachedResource) return cachedResource;

    const pendingResource = Promise.resolve()
      .then(() => resolvePath(target))
      .catch((error) => {
        onResolveError?.(error);
        return null;
      });
    resolvedResources.set(key, pendingResource);
    return pendingResource;
  };

  const verifyTranslations = Boolean(
    resolvePath !== undefined &&
      currentResourceFingerprint !== undefined &&
      cluster.contentDefaultLocale,
  );
  const resolvedResourcesByTarget = await Promise.all(
    cluster.targets.map(async (target) => {
      const fallbackTarget = cluster.contentDefaultLocale
        ? ({ ...target, locale: cluster.contentDefaultLocale } as T)
        : undefined;
      const [resource, fallbackResource] = await Promise.all([
        resolveLocalizedResource(target),
        verifyTranslations && fallbackTarget
          ? resolveLocalizedResource(fallbackTarget)
          : Promise.resolve(undefined),
      ]);
      return { target, resource, fallbackResource };
    }),
  );

  const languages: Record<string, string> = {};
  const urlsByTarget = new Map<string, string>();
  const fallbackTargets = new Set<string>();

  for (const {
    target,
    resource,
    fallbackResource,
  } of resolvedResourcesByTarget) {
    if (!resource) continue;
    const isFallback = Boolean(
      verifyTranslations &&
        target.locale !== cluster.contentDefaultLocale &&
        fallbackResource &&
        resource.fingerprint === fallbackResource.fingerprint,
    );
    if (isFallback) {
      fallbackTargets.add(targetKey(target));
      continue;
    }

    const hrefLang = normalizeHrefLang(target, includeCountry);
    const url = buildCanonicalUrl(
      storeUrl,
      withLocalePrefix(target.country, target.locale, resource.path),
    );
    languages[hrefLang] = url;
    urlsByTarget.set(targetKey(target), url);
  }

  languages["x-default"] =
    urlsByTarget.get(targetKey(cluster.xDefault)) ??
    Object.values(languages)[0] ??
    currentUrl;

  const currentIsFallback = fallbackTargets.has(targetKey(currentTarget));
  const currentMarketDefaultLocale = cluster.marketDefaultLocales.get(
    currentTarget.marketId,
  );
  const currentMarketDefaultTarget = currentMarketDefaultLocale
    ? {
        ...currentTarget,
        locale: currentMarketDefaultLocale,
      }
    : undefined;
  const canonical = currentIsFallback
    ? ((currentMarketDefaultTarget
        ? urlsByTarget.get(targetKey(currentMarketDefaultTarget))
        : undefined) ??
      urlsByTarget.get(targetKey(cluster.xDefault)) ??
      Object.values(languages)[0] ??
      currentUrl)
    : currentUrl;

  return { canonical, languages };
}

/** Two targets with one key are the same route; `x-default` compares them so. */
export function hreflangTargetKey(target: HreflangTarget): string {
  return targetKey(target);
}

function resourceKey(target: HreflangTarget): string {
  return `${target.marketId}:${target.locale.toLowerCase()}`;
}

function targetKey(target: HreflangTarget): string {
  return `${resourceKey(target)}:${target.country.toLowerCase()}`;
}
