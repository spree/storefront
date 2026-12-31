"use server";

import type { CountryCode, LocaleCode, ProductListParams } from "@spree/sdk";
import { cacheTag } from "next/cache";
import {
  type CatalogBuyer,
  getCatalogBuyer,
  getClient,
  getLocaleOptions,
} from "@/lib/spree";
import { readForBuyer } from "./buyer-reads";

/**
 * Cached product list fetch. Cache key is derived from all function
 * arguments by Next.js "use cache":
 *
 * - locale/country: determines language and market-specific pricing
 * - buyer: the customer JWT and the company they chose, sent to the Store API.
 *   The API narrows products to the buyer's catalogs (company, customer
 *   group) and prices them for the buyer, so the response is per customer and
 *   company. Each JWT is unique, so the cache is segmented too. Guests pass
 *   undefined and share one entry.
 */
export async function cachedListProducts(
  params: ProductListParams | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  buyer?: CatalogBuyer,
) {
  "use cache: remote";
  cacheTag("products");
  return readForBuyer(buyer, "catalog", (as) =>
    getClient().products.list(params, {
      ...options,
      ...as,
    }),
  );
}

export async function getProducts(params?: ProductListParams) {
  const options = await getLocaleOptions();
  const buyer = await getCatalogBuyer();
  return cachedListProducts(params, options, buyer);
}

/**
 * Persistent cached product detail fetch. Cache key is derived from:
 *
 * - slugOrId, expand: identify the product and response shape
 * - locale/country: determines language and market-specific pricing
 * - buyer: see cachedListProducts. A product outside the buyer's catalogs
 *   answers 404.
 */
export async function cachedGetProduct(
  slugOrId: string,
  expand: string[],
  options: { locale?: LocaleCode; country?: CountryCode },
  buyer?: CatalogBuyer,
) {
  "use cache: remote";
  cacheTag("products", `product:${slugOrId}`);
  return readForBuyer(buyer, "catalog", (as) =>
    getClient().products.get(
      slugOrId,
      { expand },
      {
        ...options,
        ...as,
      },
    ),
  );
}

export async function getProduct(
  slugOrId: string,
  params?: { expand?: string[] },
) {
  const options = await getLocaleOptions();
  const buyer = await getCatalogBuyer();
  return cachedGetProduct(slugOrId, params?.expand ?? [], options, buyer);
}

async function cachedGetProductFilters(
  params: Record<string, unknown> | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  buyer?: CatalogBuyer,
) {
  "use cache: remote";
  cacheTag("product-filters");
  return readForBuyer(buyer, "catalog", (as) =>
    getClient().products.filters(params, {
      ...options,
      ...as,
    }),
  );
}

export async function getProductFilters(params?: Record<string, unknown>) {
  const options = await getLocaleOptions();
  const buyer = await getCatalogBuyer();
  return cachedGetProductFilters(params, options, buyer);
}
