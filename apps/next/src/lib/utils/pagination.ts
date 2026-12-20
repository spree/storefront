export { PAGE_PARAM, pagedUrl } from "@spree/storefront/seo";

/**
 * A `?page=` value as a page number: a positive whole number, else page 1.
 * Anything past `Number.MAX_SAFE_INTEGER` is page 1 too, so the Store API
 * never receives a number it cannot read.
 */
export function parsePageParam(
  value: string | string[] | null | undefined,
): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const page = Number.parseInt(raw ?? "", 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
