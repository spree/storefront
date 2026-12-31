import type { Cart, CountryCode, LocaleCode } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import {
  isRestricted,
  type QuantityRule,
  quantityRule,
} from "@/lib/quantity-rules";
import {
  type CatalogBuyer,
  getAccessToken,
  getClient,
  getLocaleOptions,
  isJwtExpired,
} from "@/lib/spree";
import { withFallback } from "./utils";

/** Rules by variant id. A variant that is not listed can be ordered freely. */
export type QuantityRules = Record<string, QuantityRule>;

/** The most products Spree looks up at once. */
const LOOKUP_LIMIT = 100;

/**
 * How long a cart waits for its rules. By then Spree has already made the
 * change, and a stalled read is retried for over half a minute.
 */
const LOOKUP_TIMEOUT_MS = 3_000;

async function withinTimeout<T>(lookup: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("Quantity rules took too long to load")),
      LOOKUP_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([lookup, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cached like a product list, and per buyer for the same reason: the rules come
 * from the buyer's catalogs. See `cachedListProducts`.
 */
async function cachedQuantityRules(
  variantIds: string[],
  options: { locale?: LocaleCode; country?: CountryCode },
  buyer?: CatalogBuyer,
): Promise<QuantityRules> {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag("products");
  const { data } = await getClient().products.list(
    { ids: variantIds, expand: ["variants", "default_variant"] },
    { ...options, ...buyer },
  );

  const wanted = new Set(variantIds);
  const rules: QuantityRules = {};
  for (const product of data) {
    for (const variant of [
      product.default_variant,
      ...(product.variants ?? []),
    ]) {
      if (!variant || !wanted.has(variant.id)) continue;
      const rule = quantityRule(variant);
      if (isRestricted(rule)) rules[variant.id] = rule;
    }
  }
  return rules;
}

/**
 * The rules of what a cart holds. Spree does not send them with a line, so they
 * are read from the products by id, which needs Spree 6.2. Without an answer in
 * time the cart still works: Spree checks every quantity itself and says which
 * ones it takes. The same goes for a company the customer lost: the terms they
 * have without it would rule out quantities the cart may hold.
 */
export async function getCartQuantityRules(
  cart: Pick<Cart, "items" | "company_id"> | null,
): Promise<QuantityRules> {
  // Sorted, so the order of the lines does not make another cache entry.
  const variantIds = [
    ...new Set((cart?.items ?? []).map((item) => item.variant_id)),
  ].sort();
  if (!cart || variantIds.length === 0) return {};

  return withFallback(async () => {
    const options = await getLocaleOptions();
    // The cart acts as the customer until the token's last second, so this does
    // too: `getLiveAccessToken` would read as a guest for its last half minute.
    const token = await getAccessToken();
    // The cart's own company, not the one browsed for, which may lag behind.
    const buyer =
      token && !isJwtExpired(token)
        ? { token, ...(cart.company_id && { company: cart.company_id }) }
        : undefined;
    const lookups: Promise<QuantityRules>[] = [];
    for (let start = 0; start < variantIds.length; start += LOOKUP_LIMIT) {
      const ids = variantIds.slice(start, start + LOOKUP_LIMIT);
      lookups.push(cachedQuantityRules(ids, options, buyer));
    }
    return Object.assign({}, ...(await withinTimeout(Promise.all(lookups))));
  }, {});
}
