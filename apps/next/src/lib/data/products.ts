"use server";

import type { CountryCode, LocaleCode, ProductListParams } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import {
  cacheTagSuffix,
  DEFAULT_SURFACE,
  getClientForSurface,
  getLiveAccessToken,
  getLocaleOptions,
  type Surface,
} from "@/lib/spree";

/**
 * Cached product list fetch. Cache key is derived from all function
 * arguments by Next.js "use cache":
 *
 * - locale/country: determines language and market-specific pricing
 * - surface: DTC vs wholesale — different catalog + channel pricing. Baked
 *   into both the cache tag and the arguments so the two never share entries.
 * - userToken: the customer JWT, sent to the Store API on every surface.
 *   The API narrows products to the customer's catalogs (company, customer
 *   group) and prices them for the customer, so the response is per user.
 *   Each user's JWT is unique, so the cache is segmented per user. Guests
 *   pass undefined and share one entry. On the wholesale surface the token
 *   is always present — the channel 401s guests.
 */
export async function cachedListProducts(
  params: ProductListParams | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  surface: Surface,
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(`products${cacheTagSuffix(surface)}`);
  return getClientForSurface(surface).products.list(params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getProducts(
  params?: ProductListParams,
  surface: Surface = DEFAULT_SURFACE,
) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedListProducts(params, options, surface, userToken);
}

/**
 * Persistent cached product detail fetch. Cache key is derived from:
 *
 * - slugOrId, expand: identify the product and response shape
 * - locale/country: determines language and market-specific pricing
 * - surface: DTC vs wholesale — see cachedListProducts
 * - userToken: the customer JWT — see cachedListProducts. A product outside
 *   the customer's catalogs answers 404.
 */
export async function cachedGetProduct(
  slugOrId: string,
  expand: string[],
  options: { locale?: LocaleCode; country?: CountryCode },
  surface: Surface,
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(
    `products${cacheTagSuffix(surface)}`,
    `product:${slugOrId}${cacheTagSuffix(surface)}`,
  );
  return getClientForSurface(surface).products.get(
    slugOrId,
    { expand },
    {
      ...options,
      ...(userToken ? { token: userToken } : undefined),
    },
  );
}

export async function getProduct(
  slugOrId: string,
  params?: { expand?: string[] },
  surface: Surface = DEFAULT_SURFACE,
) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedGetProduct(
    slugOrId,
    params?.expand ?? [],
    options,
    surface,
    userToken,
  );
}

async function cachedGetProductFilters(
  params: Record<string, unknown> | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  surface: Surface,
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(`product-filters${cacheTagSuffix(surface)}`);
  // A collection's facets carry its sort order and counts, so collection
  // webhooks expire them by this tag (src/lib/webhooks/collections.ts).
  if (typeof params?.collection_id === "string") {
    cacheTag(`collection-filters:${params.collection_id}`);
  }
  return getClientForSurface(surface).products.filters(params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getProductFilters(
  params?: Record<string, unknown>,
  surface: Surface = DEFAULT_SURFACE,
) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedGetProductFilters(params, options, surface, userToken);
}
