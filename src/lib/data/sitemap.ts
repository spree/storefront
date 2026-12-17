"use server";

import type {
  Category,
  Collection,
  CountryCode,
  LocaleCode,
  Media,
  Policy,
  Product,
  Seller,
} from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { listPolicies } from "@/lib/data/policies";
import { getClient } from "@/lib/spree";

interface LocaleOptions {
  locale: LocaleCode;
  country: CountryCode;
}

export type SitemapProduct = Product & {
  media?: Media[];
  updated_at?: string;
};

export type SitemapCategory = Category & {
  updated_at?: string;
};

export type SitemapCollection = Pick<Collection, "id" | "permalink">;

export type SitemapSeller = Pick<Seller, "id" | "slug">;

export type SitemapPolicy = Pick<Policy, "id" | "slug" | "updated_at">;

export type SitemapResource =
  | "products"
  | "categories"
  | "collections"
  | "sellers"
  | "policies";

export async function getSitemapMarkets(options: LocaleOptions) {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("markets", "sitemap");
  return (await getClient().markets.list(options)).data;
}

export async function getSitemapResourceCount(
  resource: SitemapResource,
  marketId: string,
  options: LocaleOptions,
): Promise<number> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sitemap", resource, `sitemap-market:${marketId}`);

  const client = getClient();
  const query = { page: 1, limit: 1 };
  let count: number;
  switch (resource) {
    case "products":
      count = (await client.products.list(query, options)).meta.count;
      break;
    case "categories":
      count = (
        await client.categories.list(
          { ...query, parent_id_not_null: true },
          options,
        )
      ).meta.count;
      break;
    case "collections":
      count = (
        await client.collections.list(
          { ...query, fields: ["permalink"] },
          options,
        )
      ).meta.count;
      break;
    case "sellers":
      count = (
        await client.sellers.list({ ...query, fields: ["slug"] }, options)
      ).meta.count;
      break;
    case "policies":
      // The Store API lists every policy in one unpaginated response with no
      // count, so the count is the length of that (cached) list.
      count = (await listPolicies(options)).length;
      break;
  }
  return Math.max(0, count);
}

export async function getSitemapProductPage(
  marketId: string,
  page: number,
  limit: number,
  options: LocaleOptions,
): Promise<SitemapProduct[]> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sitemap", "products", `sitemap-market:${marketId}`);
  const response = await getClient().products.list(
    { page, limit, expand: ["media"] },
    options,
  );
  return response.data as SitemapProduct[];
}

export async function getSitemapCategoryPage(
  marketId: string,
  page: number,
  limit: number,
  options: LocaleOptions,
): Promise<SitemapCategory[]> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sitemap", "categories", `sitemap-market:${marketId}`);
  const response = await getClient().categories.list(
    { page, limit, parent_id_not_null: true },
    options,
  );
  return response.data;
}

export async function getSitemapSellerPage(
  marketId: string,
  page: number,
  limit: number,
  options: LocaleOptions,
): Promise<SitemapSeller[]> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sitemap", "sellers", `sitemap-market:${marketId}`);
  const response = await getClient().sellers.list(
    { page, limit, sort: "id", fields: ["slug"] },
    options,
  );
  return response.data;
}

export async function getSitemapCollectionPage(
  marketId: string,
  page: number,
  limit: number,
  options: LocaleOptions,
): Promise<SitemapCollection[]> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("sitemap", "collections", `sitemap-market:${marketId}`);
  const response = await getClient().collections.list(
    { page, limit, sort: "id", fields: ["permalink"] },
    options,
  );
  return response.data;
}

/**
 * One page of the store's policies. The Store API returns them all at once,
 * so a page is a slice of the same cached list `getSitemapResourceCount`
 * counted, in the order the API returns them.
 */
export async function getSitemapPolicyPage(
  _marketId: string,
  page: number,
  limit: number,
  options: LocaleOptions,
): Promise<SitemapPolicy[]> {
  const start = (page - 1) * limit;
  return (await listPolicies(options)).slice(start, start + limit);
}
