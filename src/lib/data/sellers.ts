"use server";

import type { CountryCode, LocaleCode } from "@spree/sdk";
import {
  type PaginatedResponse,
  type Product,
  type ProductListParams,
  type Seller,
  type SellerFilters,
  type SellerSort,
  SpreeError,
} from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { getSharedReadToken } from "@/lib/data/storefront-access";
import {
  type CatalogBuyer,
  getCatalogBuyer,
  getClient,
  getLocaleOptions,
} from "@/lib/spree";
import { readForBuyer } from "./buyer-reads";

type LocaleOptions = { locale?: LocaleCode; country?: CountryCode };

export interface SellerListParams {
  page?: number;
  limit?: number;
  search?: string;
  sort?: SellerSort;
}

/** Fields a seller card needs; keeps the cached directory payload small. */
const SELLER_CARD_FIELDS = [
  "id",
  "name",
  "slug",
  "about",
  "logo_url",
  "square_logo_url",
  "cover_photo_url",
];

export async function cachedListSellers(
  params: SellerListParams,
  options: LocaleOptions,
  userToken?: string,
): Promise<PaginatedResponse<Seller>> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sellers");
  const { search, ...rest } = params;
  const filters: SellerFilters = search ? { search } : {};
  return getClient().sellers.list(
    { ...rest, ...filters, fields: SELLER_CARD_FIELDS },
    { ...options, ...(userToken ? { token: userToken } : undefined) },
  );
}

/** Pass the route's `{ country, locale }`; cookies are the fallback. */
export async function getSellers(
  params: SellerListParams = {},
  options?: LocaleOptions,
): Promise<PaginatedResponse<Seller>> {
  return cachedListSellers(
    params,
    options ?? (await getLocaleOptions()),
    await getSharedReadToken(),
  );
}

/**
 * Persistent cached seller profile fetch. Returns null only for a real
 * Store API 404 (unknown slug, or a seller that is onboarding, suspended or
 * on holiday) — other failures bubble so they are not cached as not-found.
 */
export async function cachedGetSeller(
  slugOrId: string,
  expand: string[],
  options: LocaleOptions,
  userToken?: string,
): Promise<Seller | null> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sellers", `seller:${slugOrId}`);
  try {
    return await getClient().sellers.get(
      slugOrId,
      { expand },
      { ...options, ...(userToken ? { token: userToken } : undefined) },
    );
  } catch (error) {
    if (error instanceof SpreeError && error.status === 404) return null;
    throw error;
  }
}

/** Pass the route's `{ country, locale }`; cookies are the fallback. */
export async function getSeller(
  slugOrId: string,
  params?: { expand?: string[] },
  options?: LocaleOptions,
): Promise<Seller | null> {
  return cachedGetSeller(
    slugOrId,
    params?.expand ?? [],
    options ?? (await getLocaleOptions()),
    await getSharedReadToken(),
  );
}

/**
 * Persistent cached seller products fetch. Cache key is derived from all
 * function arguments (sellerId, params, locale, country, buyer). The buyer is
 * sent so the listing is narrowed to their catalogs; guests pass undefined so
 * the cache entry is shared.
 */
async function cachedListSellerProducts(
  sellerId: string,
  params: ProductListParams | undefined,
  options: LocaleOptions,
  buyer?: CatalogBuyer,
): Promise<PaginatedResponse<Product>> {
  "use cache: remote";
  cacheTag("products", `seller-products:${sellerId}`);
  return readForBuyer(buyer, "tenMinutes", (as) =>
    getClient().products.list(
      { ...params, seller_id_eq: sellerId },
      { ...options, ...as },
    ),
  );
}

/**
 * Server action for a seller's product listing. Bind the seller ID
 * (`getSellerProducts.bind(null, seller.id)`) before handing it to the
 * client-side infinite list.
 */
export async function getSellerProducts(
  sellerId: string,
  params?: ProductListParams,
): Promise<PaginatedResponse<Product>> {
  const options = await getLocaleOptions();
  const buyer = await getCatalogBuyer();
  return cachedListSellerProducts(sellerId, params, options, buyer);
}
