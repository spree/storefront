"use server";

import type { CountryCode, LocaleCode, ProductListParams } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { getClient, getLiveAccessToken, getLocaleOptions } from "@/lib/spree";

/**
 * Cached product list fetch. Cache key is derived from all function
 * arguments by Next.js "use cache":
 *
 * - locale/country: determines language and market-specific pricing
 * - userToken: the customer JWT, sent to the Store API.
 *   The API narrows products to the customer's catalogs (company, customer
 *   group) and prices them for the customer, so the response is per user.
 *   Each user's JWT is unique, so the cache is segmented per user. Guests
 *   pass undefined and share one entry.
 */
export async function cachedListProducts(
  params: ProductListParams | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag("products");
  return getClient().products.list(params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getProducts(params?: ProductListParams) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedListProducts(params, options, userToken);
}

/**
 * Persistent cached product detail fetch. Cache key is derived from:
 *
 * - slugOrId, expand: identify the product and response shape
 * - locale/country: determines language and market-specific pricing
 * - userToken: the customer JWT — see cachedListProducts. A product outside
 *   the customer's catalogs answers 404.
 */
export async function cachedGetProduct(
  slugOrId: string,
  expand: string[],
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag("products", `product:${slugOrId}`);
  return getClient().products.get(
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
) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedGetProduct(slugOrId, params?.expand ?? [], options, userToken);
}

async function cachedGetProductFilters(
  params: Record<string, unknown> | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag("product-filters");
  return getClient().products.filters(params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getProductFilters(params?: Record<string, unknown>) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedGetProductFilters(params, options, userToken);
}
