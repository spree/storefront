import type { LocaleCode } from "@spree/sdk";
import type { RouteCountry } from "@/lib/codes";

/** Browser cache lifetime for a guest's related products, in seconds. */
export const RELATED_PRODUCTS_MAX_AGE = 60;

export const RELATED_PRODUCTS_PATH = "/api/related-products";

/** A Spree prefixed id such as `ctg_86Rf07xd4z`; nothing else is sent on. */
export function isRelatedProductsId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

export function relatedProductsUrl({
  categoryId,
  productId,
  country,
  locale,
}: {
  categoryId: string;
  productId: string;
  country: RouteCountry;
  locale: LocaleCode;
}): string {
  const params = new URLSearchParams({
    category_id: categoryId,
    product_id: productId,
    country,
    locale,
  });
  return `${RELATED_PRODUCTS_PATH}?${params.toString()}`;
}
