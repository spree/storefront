import { getPathWithoutPrefix } from "@/lib/utils/path";

const LINK_KEY = "spree-agent-checkout-link";

export interface CheckoutLink {
  id: string | null;
  token: string | null;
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
