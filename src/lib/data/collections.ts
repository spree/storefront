"use server";

import type { CountryCode, LocaleCode } from "@spree/sdk";
import {
  type Collection,
  type CollectionListParams,
  type PaginatedResponse,
  type Product,
  type ProductFiltersResponse,
  type ProductListParams,
  SpreeError,
} from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getProductFilters } from "@/lib/data/products";
import { getSharedReadToken } from "@/lib/data/storefront-access";
import {
  type CatalogBuyer,
  getCatalogBuyer,
  getClient,
  getLocaleOptions,
} from "@/lib/spree";
import { readForBuyer } from "./buyer-reads";

type LocaleOptions = { locale?: LocaleCode; country?: CountryCode };

/** Fields a collection card needs; keeps the cached index payload small. */
const COLLECTION_CARD_FIELDS = [
  "id",
  "name",
  "permalink",
  "description",
  "products_count",
  "image_url",
  "image_alt",
  "square_image_url",
  "square_image_alt",
];

export async function cachedListCollections(
  params: CollectionListParams,
  options: LocaleOptions,
  userToken?: string,
): Promise<PaginatedResponse<Collection>> {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag("collections");
  return getClient().collections.list(
    { fields: COLLECTION_CARD_FIELDS, ...params },
    { ...options, ...(userToken ? { token: userToken } : undefined) },
  );
}

/** Pass the route's `{ country, locale }`; cookies are the fallback. */
export async function getCollections(
  params: CollectionListParams = {},
  options?: LocaleOptions,
): Promise<PaginatedResponse<Collection>> {
  return cachedListCollections(
    params,
    options ?? (await getLocaleOptions()),
    await getSharedReadToken(),
  );
}

/**
 * The collection the home page hero features: the first one in the
 * merchant's order, with its custom fields. Null when there is none or the
 * request fails, so the hero falls back to its own copy.
 */
export async function getHeroCollection(
  options: LocaleOptions,
): Promise<Collection | null> {
  try {
    const { data } = await cachedListCollections(
      { limit: 1, sort: "position", expand: ["custom_fields"] },
      options,
      await getSharedReadToken(),
    );
    return data[0] ?? null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("getHeroCollection: failed to load collections", error);
    return null;
  }
}

/**
 * Persistent cached collection fetch. Returns null only for a real Store API
 * 404 — other failures bubble so they are not cached as not-found. A miss is
 * kept for seconds, not the full TTL, so a collection published after it
 * shows up right away.
 */
export async function cachedGetCollection(
  idOrPermalink: string,
  options: LocaleOptions,
  userToken?: string,
): Promise<Collection | null> {
  "use cache: remote";
  cacheTag("collections", `collection:${idOrPermalink}`);
  try {
    const collection = await getClient().collections.get(
      idOrPermalink,
      {},
      { ...options, ...(userToken ? { token: userToken } : undefined) },
    );
    cacheLife("catalog");
    return collection;
  } catch (error) {
    if (error instanceof SpreeError && error.status === 404) {
      cacheLife("seconds");
      return null;
    }
    throw error;
  }
}

/** Pass the route's `{ country, locale }`; cookies are the fallback. */
export async function getCollection(
  idOrPermalink: string,
  options?: LocaleOptions,
): Promise<Collection | null> {
  return cachedGetCollection(
    idOrPermalink,
    options ?? (await getLocaleOptions()),
    await getSharedReadToken(),
  );
}

/**
 * Persistent cached collection products fetch. Goes through the collection's
 * own products endpoint so that, with no `sort`, the merchant's chosen
 * ordering (`sort_order`, including a manual arrangement) applies. The
 * buyer is sent so the listing is narrowed to their catalogs; guests pass
 * undefined so the cache entry is shared.
 */
export async function cachedListCollectionProducts(
  collectionId: string,
  params: ProductListParams | undefined,
  options: LocaleOptions,
  buyer?: CatalogBuyer,
): Promise<PaginatedResponse<Product>> {
  "use cache: remote";
  cacheTag("products", `collection-products:${collectionId}`);
  return readForBuyer(buyer, "catalog", (as) =>
    getClient().collections.products.list(collectionId, params, {
      ...options,
      ...as,
    }),
  );
}

/**
 * Server action for a collection's product listing. Bind the collection ID
 * (`getCollectionProducts.bind(null, collection.id)`) before handing it to
 * the client-side infinite list.
 */
export async function getCollectionProducts(
  collectionId: string,
  params?: ProductListParams,
): Promise<PaginatedResponse<Product>> {
  const options = await getLocaleOptions();
  const buyer = await getCatalogBuyer();
  return cachedListCollectionProducts(collectionId, params, options, buyer);
}

/**
 * Facets for a collection's listing. `collection_id` scopes the counts to the
 * collection and makes `default_sort` the collection's own sort order.
 */
export async function getCollectionFilters(
  collectionId: string,
  params: Record<string, unknown>,
): Promise<ProductFiltersResponse> {
  return getProductFilters({ ...params, collection_id: collectionId });
}
