/** The query parameter of a numbered listing page, such as `?page=2`. */
export const PAGE_PARAM = "page";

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

/**
 * A listing URL for one page. Page 1 carries no `page` parameter, so it is
 * the listing's own URL; other parameters keep their order before it.
 */
export function pagedUrl(
  url: string,
  page: number,
  params: Record<string, string | undefined> = {},
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  if (page > 1) search.set(PAGE_PARAM, String(page));
  const query = search.toString();
  return query ? `${url}?${query}` : url;
}
