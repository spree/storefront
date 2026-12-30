import type { Cart, CountryCode, LocaleCode } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { soleBuyingCompany } from "@/lib/companies";
import {
  isRestricted,
  type QuantityRule,
  quantityRule,
} from "@/lib/quantity-rules";
import {
  cacheTagSuffix,
  getAccessToken,
  getClientForSurface,
  getLocaleOptions,
  isJwtExpired,
  type Surface,
} from "@/lib/spree";
import { getCompanyMemberships } from "./companies";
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
 * Cached like a product list, and per customer for the same reason: the rules
 * come from the customer's catalogs. See `cachedListProducts`.
 */
async function cachedQuantityRules(
  variantIds: string[],
  options: { locale?: LocaleCode; country?: CountryCode },
  surface: Surface,
  userToken?: string,
): Promise<QuantityRules> {
  "use cache: remote";
  cacheLife("catalog");
  cacheTag(`products${cacheTagSuffix(surface)}`);
  const { data } = await getClientForSurface(surface).products.list(
    { ids: variantIds, expand: ["variants", "default_variant"] },
    { ...options, ...(userToken ? { token: userToken } : undefined) },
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
 * Whether the lookup answers for the cart's buyer. It can't be told the cart's
 * company: Spree takes the only one the customer has, and with several none.
 */
async function lookupKnowsBuyer(cart: Pick<Cart, "company_id">) {
  if (!cart.company_id) return true;
  const own = await getCompanyMemberships();
  return own.success && soleBuyingCompany(own.data)?.id === cart.company_id;
}

/**
 * The rules of what a cart holds. Spree does not send them with a line, so they
 * are read from the products by id, which needs Spree 6.2. Without an answer in
 * time the cart still works: Spree checks every quantity itself and says which
 * ones it takes. The same goes for a cart for one of several companies: other
 * terms would rule out quantities that company may order.
 */
export async function getCartQuantityRules(
  cart: Pick<Cart, "items" | "company_id"> | null,
  surface: Surface,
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
    const userToken = token && !isJwtExpired(token) ? token : undefined;
    const lookups: Promise<QuantityRules>[] = [];
    for (let start = 0; start < variantIds.length; start += LOOKUP_LIMIT) {
      const ids = variantIds.slice(start, start + LOOKUP_LIMIT);
      lookups.push(cachedQuantityRules(ids, options, surface, userToken));
    }
    const [known, rules] = await withinTimeout(
      Promise.all([lookupKnowsBuyer(cart), Promise.all(lookups)]),
    );
    return known ? Object.assign({}, ...rules) : {};
  }, {});
}
