"use server";

import type {
  CategoryListParams,
  CountryCode,
  LocaleCode,
  ProductListParams,
} from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { getSharedReadToken } from "@/lib/data/storefront-access";
import { getClient, getLiveAccessToken, getLocaleOptions } from "@/lib/spree";

async function cachedListCategories(
  params: CategoryListParams | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("categories");
  return getClient().categories.list(params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getCategories(
  params?: CategoryListParams,
  options?: { locale?: LocaleCode; country?: CountryCode },
) {
  const localeOptions = options ?? (await getLocaleOptions());
  return cachedListCategories(
    params,
    localeOptions,
    await getSharedReadToken(),
  );
}

export async function cachedGetCategory(
  idOrPermalink: string,
  params: { expand?: string[] } | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("category");
  return getClient().categories.get(idOrPermalink, params, {
    ...options,
    ...(userToken ? { token: userToken } : undefined),
  });
}

export async function getCategory(
  idOrPermalink: string,
  params?: { expand?: string[] },
) {
  const options = await getLocaleOptions();
  return cachedGetCategory(
    idOrPermalink,
    params,
    options,
    await getSharedReadToken(),
  );
}

/**
 * Persistent cached category products fetch. Cache key is derived from
 * all function arguments (categoryId, params, locale, country, userToken).
 * The customer JWT is sent so the listing is narrowed to the customer's
 * catalogs; guest users pass undefined so the cache entry is shared.
 */
export async function cachedListCategoryProducts(
  categoryId: string,
  params: ProductListParams | undefined,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
) {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("products", `category-products:${categoryId}`);
  return getClient().products.list(
    { ...params, in_category: categoryId },
    { ...options, ...(userToken ? { token: userToken } : undefined) },
  );
}

export async function getCategoryProducts(
  categoryId: string,
  params?: ProductListParams,
) {
  const options = await getLocaleOptions();
  const userToken = await getLiveAccessToken();
  return cachedListCategoryProducts(categoryId, params, options, userToken);
}
