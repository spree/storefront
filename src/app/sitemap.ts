import type { LocaleCode } from "@spree/sdk";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { DEFAULT_LOCALE, resolveSupportedLocale } from "@/i18n/locales";
import {
  getMarketLocaleTargets,
  type MarketLocaleTarget,
} from "@/i18n/markets";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import { showsSellers } from "@/lib/data/seller-pages";
import {
  getSitemapCategoryPage,
  getSitemapCollectionPage,
  getSitemapMarkets,
  getSitemapPolicyPage,
  getSitemapProductPage,
  getSitemapResourceCount,
  getSitemapSellerPage,
  type SitemapCategory,
  type SitemapCollection,
  type SitemapPolicy,
  type SitemapProduct,
  type SitemapResource,
  type SitemapSeller,
} from "@/lib/data/sitemap";
import { isSignInRequired } from "@/lib/data/storefront-access";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { getDefaultCountry, getDefaultLocale, getStoreUrl } from "@/lib/store";

type CountryLocale = MarketLocaleTarget;

/** A sitemap's country and language, as its URLs spell them. */
interface LocaleOptions {
  locale: LocaleCode;
  country: RouteCountry;
}

type SitemapEntry = MetadataRoute.Sitemap[number];

interface LocaleCatalog extends LocaleOptions {
  marketId: string;
  /** Items per resource; 0 for a resource that is disabled or skipped. */
  counts: Record<SitemapResource, number>;
  /** Whether the store shows sellers, and so has the page that lists them. */
  sellerDirectory: boolean;
}

/**
 * A sitemap entry whose `url` is relative to `/{country}/{locale}`, so a
 * translated page can be shared by every country using that locale. `null`
 * marks an item that is counted but not listed (a root category).
 */
type RelativeEntry = SitemapEntry | null;

/** Store API pages already requested during one sitemap response. */
type PageCaches = Record<
  SitemapResource,
  Map<string, Promise<RelativeEntry[]>>
>;

/**
 * hreflang clusters of the static pages, by path relative to
 * `/{country}/{locale}`, built once per sitemap response.
 */
type StaticAlternatesCache = Map<
  string,
  Promise<Record<string, string> | undefined>
>;

/**
 * A run of consecutive sitemap positions: one country/locale's static pages,
 * its page of sellers, or one of its resources.
 */
interface Segment {
  target: CountryLocale;
  catalog: LocaleCatalog;
  resource: SitemapResource | "static" | "sellerDirectory";
  size: number;
}

interface ResourceSource {
  /** Off resources are never counted or fetched. */
  enabled: () => boolean | Promise<boolean>;
  /**
   * Optional resources are extras: a failing count skips them for that
   * locale instead of failing the sitemap.
   */
  optional: boolean;
  loadPage: (
    marketId: string,
    page: number,
    limit: number,
    options: LocaleOptions,
  ) => Promise<RelativeEntry[]>;
}

/** A page loader's arguments with its options in the Store API's codes. */
function apiArgs([marketId, page, limit, options]: Parameters<
  ResourceSource["loadPage"]
>) {
  return [marketId, page, limit, storeApiOptions(options)] as const;
}

/**
 * Every resource listed per country/locale, in sitemap order. Required
 * resources of every country/locale come first and optional ones after them
 * (see `layoutSegments`), so chunk positions follow this order within each
 * of the two sections.
 */
const RESOURCES: Record<SitemapResource, ResourceSource> = {
  products: {
    enabled: () => true,
    optional: false,
    loadPage: async (...args) =>
      (await getSitemapProductPage(...apiArgs(args))).map(productEntry),
  },
  categories: {
    enabled: () => true,
    optional: false,
    loadPage: async (...args) =>
      (await getSitemapCategoryPage(...apiArgs(args))).map(categoryEntry),
  },
  collections: {
    enabled: () => true,
    optional: true,
    loadPage: async (...args) =>
      (await getSitemapCollectionPage(...apiArgs(args))).map(collectionEntry),
  },
  sellers: {
    enabled: () => showsSellers(),
    optional: true,
    loadPage: async (...args) =>
      (await getSitemapSellerPage(...apiArgs(args))).map(sellerEntry),
  },
  // Optional: a store without policies, or a failing policies endpoint, must
  // not take products and categories out of the sitemap.
  policies: {
    enabled: () => true,
    optional: true,
    loadPage: async (...args) =>
      (await getSitemapPolicyPage(...apiArgs(args))).map(policyEntry),
  },
};

const RESOURCE_ORDER = Object.keys(RESOURCES) as SitemapResource[];

/**
 * Google permits 50,000 URLs, but 10,000 keeps each request below roughly 100
 * Store API pages and avoids long-running sitemap responses on large catalogs.
 */
const URLS_PER_SITEMAP = 10_000;
const ITEMS_PER_PAGE = 100;
const MAX_PAGES = 1000;
const MAX_CONCURRENT_PAGE_REQUESTS = 8;
const MAX_CONCURRENT_CATALOG_REQUESTS = 4;
/** Maximum items we can actually fetch, given pagination limits. */
const MAX_FETCHABLE_ITEMS = ITEMS_PER_PAGE * MAX_PAGES;

/**
 * Default locale options for build-time API calls. During build, cookies() is
 * not available, so sitemap requests always pass explicit locale options.
 */
function getDefaultLocaleOptions(): LocaleOptions {
  return {
    locale: resolveSupportedLocale(getDefaultLocale()) ?? DEFAULT_LOCALE,
    country: getDefaultCountry(),
  };
}

async function resolveLocaleCatalogs(
  countryLocales: CountryLocale[],
): Promise<Map<string, LocaleCatalog>> {
  const uniqueTargets = new Map<string, CountryLocale>();

  for (const target of countryLocales) {
    const key = catalogKey(target);
    if (!uniqueTargets.has(key)) uniqueTargets.set(key, target);
  }

  const targets = Array.from(uniqueTargets.entries());
  const entries: Array<readonly [string, LocaleCatalog]> = [];
  for (
    let offset = 0;
    offset < targets.length;
    offset += MAX_CONCURRENT_CATALOG_REQUESTS
  ) {
    const batch = targets.slice(
      offset,
      offset + MAX_CONCURRENT_CATALOG_REQUESTS,
    );
    entries.push(
      ...(await Promise.all(
        batch.map(
          async ([key, target]) =>
            [key, await buildLocaleCatalog(target)] as const,
        ),
      )),
    );
  }
  return new Map(entries);
}

function catalogKey(target: { marketId: string; locale: LocaleCode }): string {
  return `${target.marketId}:${target.locale.toLowerCase()}`;
}

/**
 * Splits the sitemap into bounded files. Counts are fetched once per
 * Market/locale pair: countries in one Market share an inventory, while two
 * Markets using the same locale may expose entirely different catalogs.
 */
export async function generateSitemaps(): Promise<Array<{ id: number }>> {
  try {
    return await countSitemaps();
  } catch {
    // API may be unavailable at build time. Return a single sitemap chunk that
    // will be populated on demand when the API recovers.
    return [{ id: 0 }];
  }
}

/**
 * The sitemap chunks, as `generateSitemaps` returns them, but throwing when
 * the Store API can't be reached, so a caller that caches the list can tell
 * an outage from a small catalog.
 */
export async function countSitemaps(): Promise<Array<{ id: number }>> {
  // Empty, but still there: the route needs at least one file.
  if (await isSignInRequired()) return [{ id: 0 }];

  const countryLocales = await resolveCountryLocales();
  const catalogs = await resolveLocaleCatalogs(countryLocales);
  const totalUrls = countryLocales.reduce((total, target) => {
    const catalog = catalogs.get(catalogKey(target));
    return total + (catalog ? catalogSize(catalog) : 0);
  }, 0);
  const sitemapCount = Math.max(1, Math.ceil(totalUrls / URLS_PER_SITEMAP));

  return Array.from({ length: sitemapCount }, (_, id) => ({ id }));
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  await connection();
  const id = Number(await props.id);
  if (!Number.isSafeInteger(id) || id < 0) return [];

  const baseUrl = resolveBaseUrl();
  if (!baseUrl) return [];

  // Search engines can't open a page of a store that requires sign-in.
  if (await isSignInRequired()) return [];

  let countryLocales: CountryLocale[];
  let catalogs: Map<string, LocaleCatalog>;

  try {
    countryLocales = await resolveCountryLocales();
    catalogs = await resolveLocaleCatalogs(countryLocales);
  } catch (error) {
    console.error("Sitemap generation failed: API unavailable.", error);
    return [];
  }

  const chunkStart = id * URLS_PER_SITEMAP;
  const chunkEnd = chunkStart + URLS_PER_SITEMAP;
  const pageCaches = Object.fromEntries(
    RESOURCE_ORDER.map((resource) => [resource, new Map()]),
  ) as PageCaches;
  const staticAlternates: StaticAlternatesCache = new Map();

  // Segments overlapping this chunk, with the item range each contributes.
  const slices: Array<{ segment: Segment; start: number; end: number }> = [];
  let position = 0;
  for (const segment of layoutSegments(countryLocales, catalogs)) {
    const segmentStart = position;
    position += segment.size;
    if (position <= chunkStart) continue;
    if (segmentStart >= chunkEnd) break;
    const range = intersectRange(segmentStart, position, chunkStart, chunkEnd);
    if (range) {
      slices.push({
        segment,
        start: range.start - segmentStart,
        end: range.end - segmentStart,
      });
    }
  }

  const entries: MetadataRoute.Sitemap = [];
  for (
    let offset = 0;
    offset < slices.length;
    offset += MAX_CONCURRENT_CATALOG_REQUESTS
  ) {
    const batch = slices.slice(
      offset,
      offset + MAX_CONCURRENT_CATALOG_REQUESTS,
    );
    const results = await Promise.allSettled(
      batch.map(({ segment, start, end }) =>
        loadSegmentEntries(
          baseUrl,
          segment,
          start,
          end,
          pageCaches,
          staticAlternates,
        ),
      ),
    );

    for (const [index, result] of results.entries()) {
      if (result.status === "fulfilled") {
        entries.push(...result.value);
      } else {
        const { segment } = batch[index];
        console.error(
          `Sitemap: skipping ${segment.resource} for ${segment.target.country}/${segment.target.locale}.`,
          result.reason,
        );
      }
    }
  }

  return entries;
}

/**
 * Sitemap positions in order. Every country/locale's static pages and
 * required resources come first; optional resources follow, after all of
 * them. A failed optional count can differ between the request that counts
 * chunks and the one that renders a chunk, so it may only shift other
 * optional entries, never products or categories.
 */
function layoutSegments(
  countryLocales: CountryLocale[],
  catalogs: Map<string, LocaleCatalog>,
): Segment[] {
  const targets = countryLocales.flatMap((target) => {
    const catalog = catalogs.get(catalogKey(target));
    return catalog ? [{ target, catalog }] : [];
  });
  const required = RESOURCE_ORDER.filter(
    (resource) => !RESOURCES[resource].optional,
  );
  const optional = RESOURCE_ORDER.filter(
    (resource) => RESOURCES[resource].optional,
  );

  return [
    ...targets.flatMap(({ target, catalog }): Segment[] => [
      {
        target,
        catalog,
        resource: "static",
        size: STATIC_ENTRIES.length,
      },
      ...required.map((resource) => ({
        target,
        catalog,
        resource,
        size: catalog.counts[resource],
      })),
    ]),
    ...targets.flatMap(({ target, catalog }): Segment[] => [
      {
        target,
        catalog,
        resource: "sellerDirectory",
        size: catalog.sellerDirectory ? 1 : 0,
      },
      ...optional.map((resource) => ({
        target,
        catalog,
        resource,
        size: catalog.counts[resource],
      })),
    ]),
  ];
}

async function loadSegmentEntries(
  baseUrl: string,
  segment: Segment,
  start: number,
  end: number,
  pageCaches: PageCaches,
  staticAlternates: StaticAlternatesCache,
): Promise<MetadataRoute.Sitemap> {
  const basePath = `${baseUrl}/${segment.target.country}/${segment.target.locale}`;
  if (segment.resource === "static" || segment.resource === "sellerDirectory") {
    const entries =
      segment.resource === "static" ? STATIC_ENTRIES : [SELLER_DIRECTORY_ENTRY];
    return Promise.all(
      entries
        .slice(start, end)
        .map((entry) =>
          withStaticAlternates(
            { ...entry, url: `${basePath}${entry.url}` },
            entry.url,
            baseUrl,
            segment.target,
            staticAlternates,
          ),
        ),
    );
  }

  const relative = await fetchEntryRange(
    segment.resource,
    segment.catalog,
    start,
    end,
    pageCaches,
  );
  return relative.flatMap((entry) =>
    entry ? [{ ...entry, url: `${basePath}${entry.url}` }] : [],
  );
}

function resolveBaseUrl(): string | undefined {
  const candidate = (getStoreUrl() || "").replace(/\/$/, "");

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported protocol: ${parsed.protocol}`);
    }
    return parsed.origin + parsed.pathname.replace(/\/$/, "");
  } catch {
    console.error(
      "Sitemap generation skipped: neither NEXT_PUBLIC_SITE_URL nor " +
        "NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL is set or valid. " +
        "Sitemaps require absolute http(s) URLs.",
    );
    return undefined;
  }
}

function catalogSize(catalog: LocaleCatalog): number {
  return RESOURCE_ORDER.reduce(
    (size, resource) => size + catalog.counts[resource],
    STATIC_ENTRIES.length + (catalog.sellerDirectory ? 1 : 0),
  );
}

function intersectRange(
  rangeStart: number,
  rangeEnd: number,
  chunkStart: number,
  chunkEnd: number,
): { start: number; end: number } | undefined {
  const start = Math.max(rangeStart, chunkStart);
  const end = Math.min(rangeEnd, chunkEnd);
  return start < end ? { start, end } : undefined;
}

/**
 * Fixed pages listed once per country/locale. The count feeds chunk
 * positioning, so it must not depend on anything but configuration.
 */
const STATIC_ENTRIES: SitemapEntry[] = [
  { url: "", changeFrequency: "daily", priority: 1 },
  { url: "/products", changeFrequency: "daily", priority: 0.8 },
  { url: "/collections", changeFrequency: "weekly", priority: 0.6 },
];

/**
 * The page that lists the sellers. Placed with the optional resources: it
 * follows a store setting, which can change between the request that counts
 * chunks and the one that renders a chunk.
 */
const SELLER_DIRECTORY_ENTRY: SitemapEntry = {
  url: "/sellers",
  changeFrequency: "weekly",
  priority: 0.6,
};

/**
 * Adds hreflang alternates to a static page. Its path is the same in every
 * country and locale, so the cluster is the one the page's HTML emits
 * (`buildHreflangLanguages` without a resolver), built once per path and
 * shared by every country/locale. An entry whose own URL is not in that
 * cluster, or a cluster with a single language, gets no alternates.
 *
 * Records (products, categories, collections, policies) get none: their
 * slugs are translated, and confirming each translation costs a Store API
 * request per record per locale. Their HTML pages carry hreflang instead.
 */
async function withStaticAlternates(
  entry: SitemapEntry,
  path: string,
  baseUrl: string,
  target: CountryLocale,
  cache: StaticAlternatesCache,
): Promise<SitemapEntry> {
  let cluster = cache.get(path);
  if (!cluster) {
    cluster = buildHreflangLanguages({
      storeUrl: baseUrl,
      country: target.country,
      locale: target.locale,
      path,
    }).catch(() => undefined);
    cache.set(path, cluster);
  }

  const languages = await cluster;
  if (!languages || !Object.values(languages).includes(entry.url)) {
    return entry;
  }
  const languageCount = Object.keys(languages).filter(
    (language) => language !== "x-default",
  ).length;
  return languageCount > 1 ? { ...entry, alternates: { languages } } : entry;
}

function productEntry(product: SitemapProduct): SitemapEntry {
  return {
    url: `/products/${product.slug}`,
    ...(product.updated_at
      ? { lastModified: new Date(product.updated_at) }
      : {}),
    changeFrequency: "weekly",
    priority: 0.6,
    ...(product.media && product.media.length > 0
      ? {
          images: product.media
            .map((image) => image.original_url || image.large_url)
            .filter((url: string | null): url is string => url != null),
        }
      : {}),
  };
}

function categoryEntry(category: SitemapCategory): RelativeEntry {
  if (category.is_root) return null;
  return {
    url: `/c/${category.permalink}`,
    ...(category.updated_at
      ? { lastModified: new Date(category.updated_at) }
      : {}),
    changeFrequency: "weekly",
    priority: 0.5,
  };
}

function collectionEntry(collection: SitemapCollection): SitemapEntry {
  return {
    url: `/collections/${collection.permalink}`,
    changeFrequency: "weekly",
    priority: 0.5,
  };
}

function policyEntry(policy: SitemapPolicy): SitemapEntry {
  return {
    url: `/policies/${policy.slug}`,
    ...(policy.updated_at ? { lastModified: new Date(policy.updated_at) } : {}),
    changeFrequency: "monthly",
    priority: 0.3,
  };
}

function sellerEntry(seller: SitemapSeller): SitemapEntry {
  return {
    url: `/sellers/${seller.slug}`,
    changeFrequency: "weekly",
    priority: 0.5,
  };
}

/** Resolve every valid country/locale URL exposed by configured Markets. */
async function resolveCountryLocales(): Promise<CountryLocale[]> {
  const localeOptions = getDefaultLocaleOptions();
  const markets = await getSitemapMarkets(storeApiOptions(localeOptions));
  const targets = getMarketLocaleTargets(markets);

  return targets.length > 0
    ? targets
    : [
        {
          marketId: "default",
          country: localeOptions.country,
          locale:
            resolveSupportedLocale(localeOptions.locale) ?? DEFAULT_LOCALE,
        },
      ];
}

async function buildLocaleCatalog(
  target: CountryLocale,
): Promise<LocaleCatalog> {
  const localeOptions = { locale: target.locale, country: target.country };
  const counts = await Promise.all(
    RESOURCE_ORDER.map(async (resource) => {
      const source = RESOURCES[resource];
      if (!(await source.enabled())) return 0;
      const count = getSitemapResourceCount(
        resource,
        target.marketId,
        storeApiOptions(localeOptions),
      );
      // An optional extra that fails to count drops only its own pages,
      // never the products and categories alongside it.
      return source.optional
        ? count.catch((error) => {
            console.error(
              `Sitemap: skipping ${resource} for ${target.country}/${target.locale}.`,
              error,
            );
            return 0;
          })
        : count;
    }),
  );

  return {
    marketId: target.marketId,
    ...localeOptions,
    sellerDirectory: await RESOURCES.sellers.enabled(),
    counts: Object.fromEntries(
      RESOURCE_ORDER.map((resource, index) => [
        resource,
        Math.min(counts[index], MAX_FETCHABLE_ITEMS),
      ]),
    ) as Record<SitemapResource, number>,
  };
}

function fetchEntryRange(
  resource: SitemapResource,
  catalog: LocaleCatalog,
  start: number,
  end: number,
  pageCaches: PageCaches,
): Promise<RelativeEntry[]> {
  return fetchItemRange(start, end, (page) =>
    getCachedPage(resource, catalog, page, pageCaches[resource]),
  );
}

async function fetchItemRange<T>(
  start: number,
  end: number,
  loadPage: (page: number) => Promise<T[]>,
): Promise<T[]> {
  if (start >= end) return [];

  const firstPage = Math.floor(start / ITEMS_PER_PAGE) + 1;
  const lastPage = Math.ceil(end / ITEMS_PER_PAGE);
  const pages = Array.from(
    { length: lastPage - firstPage + 1 },
    (_, index) => firstPage + index,
  );
  const items: T[] = [];

  for (
    let offset = 0;
    offset < pages.length;
    offset += MAX_CONCURRENT_PAGE_REQUESTS
  ) {
    const batch = pages.slice(offset, offset + MAX_CONCURRENT_PAGE_REQUESTS);
    const results = await Promise.all(batch.map(loadPage));
    for (const result of results) items.push(...result);
  }

  const loadedRangeStart = (firstPage - 1) * ITEMS_PER_PAGE;
  return items.slice(start - loadedRangeStart, end - loadedRangeStart);
}

function getCachedPage(
  resource: SitemapResource,
  catalog: LocaleCatalog,
  page: number,
  cache: PageCaches[SitemapResource],
): Promise<RelativeEntry[]> {
  const key = `${catalogKey(catalog)}:${page}`;
  let cached = cache.get(key);
  if (!cached) {
    cached = RESOURCES[resource]
      .loadPage(catalog.marketId, page, ITEMS_PER_PAGE, {
        locale: catalog.locale,
        country: catalog.country,
      })
      .catch((error) => {
        cache.delete(key);
        throw error;
      });
    cache.set(key, cached);
  }
  return cached;
}
