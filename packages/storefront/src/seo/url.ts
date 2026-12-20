/**
 * The query parameter of a numbered listing page, such as `?page=2`. The
 * storefront's listings and their Markdown versions share it.
 */
export const PAGE_PARAM = "page";

/** The query parameter of the product listing's search terms, `?q=`. */
export const SEARCH_QUERY_PARAM = "q";

/**
 * Ensure a URL has a protocol prefix.
 * If the URL doesn't start with http:// or https://, prepend https://.
 */
export function ensureProtocol(url: string): string {
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Build a full canonical URL from a store URL and a relative path.
 */
export function buildCanonicalUrl(storeUrl: string, path: string): string {
  const base = ensureProtocol(storeUrl).replace(/\/$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

/**
 * Strip HTML tags from a string.
 */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

/** A storefront path under its country and language, such as `/us/en/products`. */
export function withLocalePrefix(
  country: string,
  locale: string,
  path: string,
): string {
  const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";
  return `/${country.toLowerCase()}/${locale}${normalizedPath}`;
}

/** A page's own URL in one country and language, whatever its canonical. */
export function localizedPageUrl(
  storeUrl: string,
  country: string,
  locale: string,
  path: string,
): string {
  return buildCanonicalUrl(storeUrl, withLocalePrefix(country, locale, path));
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
