"use server";

import type { LocaleCode, RequestOptions } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import {
  MAX_QUICK_ORDER_ROWS,
  matchSku,
  type SkuMatch,
  suggestVariants,
  type VariantSuggestion,
  variantSuggestions,
} from "@/lib/quick-order";
import {
  getAccessToken,
  getClient,
  getLocaleOptions,
  withAuthRefresh,
} from "@/lib/spree";
import { askForBuyingCompany } from "./buyer-reads";
import { withFallback } from "./utils";

/** An SKU's variant, or why there is none; `failed` when Spree didn't answer. */
export type SkuLookup = SkuMatch | { found: false; reason: "failed" };

/** The variants, with the price breaks shown under a row. */
const EXPAND = ["variants", "variants.price_breaks"];
const SEARCH_LIMIT = 25;
/** Past this many products, an SKU is too short to search for. */
const MAX_SEARCH_PAGES = 4;
const PARALLEL_SEARCHES = 5;

/**
 * Variants matching a product name or SKU, in the buyer's catalogs and at
 * their prices. Not cached: the buyer is about to order what it says.
 */
export async function searchVariants(
  query: string,
  limit = 8,
): Promise<VariantSuggestion[]> {
  const search = query.trim();
  if (search.length < 2 || !(await getAccessToken())) return [];

  return withFallback(async () => {
    const localeOptions = await getLocaleOptions();
    const { data } = await withAuthRefresh((options) =>
      askForBuyingCompany((company) =>
        getClient().products.list(
          { search, expand: EXPAND, limit },
          { ...options, ...localeOptions, ...company },
        ),
      ),
    );
    return suggestVariants(
      search,
      variantSuggestions(data, localeOptions.locale),
      limit,
    );
  }, []);
}

async function lookUpSku(
  sku: string,
  options: RequestOptions,
  locale: LocaleCode | undefined,
): Promise<SkuMatch> {
  const candidates: VariantSuggestion[] = [];
  for (let page = 1; page <= MAX_SEARCH_PAGES; page++) {
    const { data, meta } = await getClient().products.list(
      { search: sku, expand: EXPAND, limit: SEARCH_LIMIT, page },
      options,
    );
    candidates.push(...variantSuggestions(data, locale));
    if (page >= meta.pages) return matchSku(sku, candidates);
  }
  // Not every match was read: the SKU may still exist, or exist twice.
  return { found: false, reason: "ambiguous" };
}

/**
 * Finds the variants a list of SKUs names, in the order given. The Store API
 * can't look up several SKUs at once, so each distinct one is a search, a few
 * at a time. One that fails says so and leaves the others alone.
 *
 * An SKU outside the buyer's catalogs reads as `unknown`: Spree doesn't tell
 * the two apart.
 */
export async function lookUpSkus(skus: string[]): Promise<SkuLookup[]> {
  const keys = skus
    .slice(0, MAX_QUICK_ORDER_ROWS)
    .map((sku) => sku.trim().toLowerCase());
  const pending = [...new Set(keys)].filter(Boolean);
  const found = new Map<string, SkuLookup>();
  const localeOptions = await getLocaleOptions();

  const worker = async () => {
    for (let sku = pending.shift(); sku; sku = pending.shift()) {
      const wanted = sku;
      try {
        found.set(
          wanted,
          await withAuthRefresh((options) =>
            askForBuyingCompany((company) =>
              lookUpSku(
                wanted,
                { ...options, ...localeOptions, ...company },
                localeOptions.locale,
              ),
            ),
          ),
        );
      } catch (error) {
        unstable_rethrow(error);
        console.error(error);
        found.set(wanted, { found: false, reason: "failed" });
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_SEARCHES }, worker));

  return keys.map(
    (sku) => found.get(sku) ?? { found: false, reason: "unknown" },
  );
}
