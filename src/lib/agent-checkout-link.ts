import type { Cart, CountryCode, LocaleCode } from "@spree/sdk";
import type { CountryWithMarket } from "@/contexts/StoreContext";
import { routeCountryOf } from "@/lib/codes";
import { getPathWithoutPrefix } from "@/lib/utils/path";

const LINK_KEY = "spree-agent-checkout-link";

export interface CheckoutLink {
  id: string | null;
  token: string | null;
}

/** Where a cart is sold, and in which language. */
export interface CartRegion {
  marketId: string | null;
  country: CountryCode | null;
  locale: LocaleCode | null;
}

export function cartRegion(cart: Cart): CartRegion {
  return {
    marketId: cart.market_id ?? null,
    country: cart.shipping_address?.country_code ?? null,
    locale: cart.locale ?? null,
  };
}

/**
 * The `/country/locale` prefix a cart is checked out under: the page's own
 * when it is in the cart's market, or that market is not one the storefront
 * serves.
 */
export function regionBasePath(
  region: CartRegion | null,
  basePath: string,
  countries: CountryWithMarket[],
): string {
  const sold = countries.filter(
    (entry) => region?.marketId && entry.marketId === region.marketId,
  );
  const pageCountry = basePath.split("/")[1];
  if (sold.some((entry) => routeCountryOf(entry.iso) === pageCountry)) {
    return basePath;
  }
  const target = sold.find((entry) => entry.iso === region?.country) ?? sold[0];
  if (!target) return basePath;
  const locale =
    target.supported_locales.find((code) => code === region?.locale) ??
    target.default_locale;
  return `/${routeCountryOf(target.iso)}/${locale}`;
}

/** Whether the page is the one an agent's checkout link opens. */
export function isCheckoutLinkPage(pathname: string): boolean {
  return getPathWithoutPrefix(pathname) === "/cart/resume";
}

/**
 * The link this tab opened, kept until it is used or the shopper opens another
 * page: its token leaves the address bar, so a reload or a change of language
 * would otherwise lose it.
 */
export function keptLink(): CheckoutLink {
  try {
    const { id, token } = JSON.parse(
      window.sessionStorage.getItem(LINK_KEY) ?? "{}",
    );
    return { id: id ?? null, token: token ?? null };
  } catch {
    return { id: null, token: null };
  }
}

export function keepLink(link: CheckoutLink) {
  try {
    window.sessionStorage.setItem(LINK_KEY, JSON.stringify(link));
  } catch {
    // Storage is blocked: the link lasts as long as the page.
  }
}

export function forgetLink() {
  try {
    window.sessionStorage.removeItem(LINK_KEY);
  } catch {
    // Nothing was kept.
  }
}
