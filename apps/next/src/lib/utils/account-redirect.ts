import { INTERNAL_ORIGIN, resolveLocalPath } from "./path";

function isAllowedLocalizedDestination(
  pathname: string,
  basePath: string,
): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

/**
 * Resolve a login return target without allowing cross-origin or cross-market
 * navigation: a safe local path inside the current market's base path, such
 * as an account page, checkout, or the product page a guest tried to save to
 * their wishlist.
 */
export function resolveAccountRedirect(
  redirect: string | null | undefined,
  basePath: string,
): string | null {
  const target = resolveLocalPath(redirect);
  if (!target) return null;

  const { pathname } = new URL(target, INTERNAL_ORIGIN);
  return isAllowedLocalizedDestination(pathname, basePath) ? target : null;
}

export function buildAccountLoginHref(
  basePath: string,
  returnTo?: string | null,
): string {
  const accountPath = `${basePath}/account`;
  const safeReturnTo = resolveAccountRedirect(returnTo, basePath);

  if (!safeReturnTo || safeReturnTo === accountPath) return accountPath;

  return `${accountPath}?redirect=${encodeURIComponent(safeReturnTo)}`;
}

/**
 * Move a validated localized return target to a new market prefix.
 * The page suffix, query string, and hash belong to the target and must stay
 * intact when the storefront country or locale changes.
 */
export function rebaseAccountRedirect(
  redirect: string | null | undefined,
  currentBasePath: string,
  nextBasePath: string,
): string | null {
  const safeRedirect = resolveAccountRedirect(redirect, currentBasePath);
  if (!safeRedirect) return null;

  const target = new URL(safeRedirect, INTERNAL_ORIGIN);
  const currentPrefix = `${currentBasePath}/`;
  const nextPath =
    target.pathname === currentBasePath
      ? nextBasePath
      : target.pathname.startsWith(currentPrefix)
        ? `${nextBasePath}${target.pathname.slice(currentBasePath.length)}`
        : null;

  if (!nextPath) return null;

  return resolveAccountRedirect(
    `${nextPath}${target.search}${target.hash}`,
    nextBasePath,
  );
}

/**
 * Rebase a login return target inside a URL search string. Invalid redirect
 * values are discarded instead of being carried into another market.
 */
export function rebaseAccountRedirectSearch(
  search: string,
  currentBasePath: string,
  nextBasePath: string,
): string {
  const params = new URLSearchParams(search);
  const redirect = params.get("redirect");
  if (redirect === null) return search;

  const rebasedRedirect = rebaseAccountRedirect(
    redirect,
    currentBasePath,
    nextBasePath,
  );
  if (rebasedRedirect) {
    params.set("redirect", rebasedRedirect);
  } else {
    params.delete("redirect");
  }

  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}
