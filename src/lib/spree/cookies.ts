import type { LocaleCode } from "@spree/sdk";
import { io } from "next/cache";
import { cookies } from "next/headers";
import {
  type CompanyDraft,
  decodeCompanyDraft,
  encodeCompanyDraft,
} from "@/lib/companies";
import { getBuyerIpOptions } from "./buyer-ip";
import { getConfig } from "./config";
import { liveAccessToken } from "./jwt";
import { getLocaleOptions } from "./locale";
import {
  cartCookieBaseName,
  DEFAULT_SURFACE,
  SURFACES,
  type Surface,
} from "./surface";

const DEFAULT_CART_COOKIE = "_spree_cart_token";
const DEFAULT_ACCESS_TOKEN_COOKIE = "_spree_jwt";
const DEFAULT_REFRESH_TOKEN_COOKIE = "_spree_refresh_token";
const CART_TOKEN_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const REPLACED_CART_MAX_AGE = 60 * 60 * 24; // 1 day
const MAX_REPLACED_CARTS = 5;
const ACCESS_TOKEN_MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const REFRESH_TOKEN_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/**
 * Whether the current execution context may write cookies. Next.js allows
 * cookie mutation only in Server Actions and Route Handlers, never during a
 * Server Component render. We probe with a harmless deletion of a throwaway
 * cookie: it succeeds in a writable context and throws otherwise.
 */
export async function canPersistCookies(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    cookieStore.set("_spree_write_probe", "", { maxAge: -1, path: "/" });
    return true;
  } catch {
    return false;
  }
}

function getCartCookieName(surface: Surface = DEFAULT_SURFACE): string {
  if (surface === "wholesale") return cartCookieBaseName(surface);
  try {
    return getConfig().cartCookieName ?? DEFAULT_CART_COOKIE;
  } catch {
    return DEFAULT_CART_COOKIE;
  }
}

function getCartIdCookieName(surface: Surface = DEFAULT_SURFACE): string {
  return `${getCartCookieName(surface)}_id`;
}

function getReplacedCartCookieName(surface: Surface): string {
  return `${getCartCookieName(surface)}_replaced`;
}

export function getAccessTokenCookieName(): string {
  try {
    return getConfig().accessTokenCookieName ?? DEFAULT_ACCESS_TOKEN_COOKIE;
  } catch {
    return DEFAULT_ACCESS_TOKEN_COOKIE;
  }
}

// --- Cart Cookies (token + ID always managed together) ---
//
// Cart cookies are surface-scoped: the DTC and wholesale carts live in separate
// cookie pairs so a customer can hold both at once. `surface` defaults to DTC,
// preserving every existing caller.

/**
 * This browser's cart token. Pass `cartId` to finish the checkout of that
 * cart: when an agent's cart replaced it meanwhile, this is the replaced
 * cart's token (see `keepReplacedCart`).
 */
export async function getCartToken(
  surface: Surface = DEFAULT_SURFACE,
  cartId?: string,
): Promise<string | undefined> {
  const cookieStore = await cookies();
  if (
    cartId &&
    cookieStore.get(getCartIdCookieName(surface))?.value !== cartId
  ) {
    const replaced = (await getReplacedCarts(surface)).find(
      ([id]) => id === cartId,
    );
    if (replaced) return replaced[1];
  }
  return cookieStore.get(getCartCookieName(surface))?.value;
}

/** The carts replaced in this browser lately, newest first, as [id, token]. */
async function getReplacedCarts(surface: Surface): Promise<string[][]> {
  const cookieStore = await cookies();
  const value = cookieStore.get(getReplacedCartCookieName(surface))?.value;
  return (value?.split(",") ?? [])
    .map((entry) => entry.split(":"))
    .filter(([id, token]) => id && token);
}

/**
 * Remembers the cart this browser holds before `nextCartId` replaces it. A
 * guest may be paying for it on a payment provider's page, and only its token
 * can confirm that payment when they come back.
 */
export async function keepReplacedCart(
  nextCartId: string,
  surface: Surface = DEFAULT_SURFACE,
): Promise<void> {
  const [id, token] = [await getCartId(surface), await getCartToken(surface)];
  if (!id || !token || id === nextCartId) return;
  const earlier = (await getReplacedCarts(surface)).filter(
    ([earlierId]) => earlierId !== id,
  );
  const kept = [[id, token], ...earlier].slice(0, MAX_REPLACED_CARTS);
  const cookieStore = await cookies();
  const value = kept.map((entry) => entry.join(":")).join(",");
  cookieStore.set(getReplacedCartCookieName(surface), value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: REPLACED_CART_MAX_AGE,
  });
}

export async function getCartId(
  surface: Surface = DEFAULT_SURFACE,
): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(getCartIdCookieName(surface))?.value;
}

export async function setCartCookies(
  id: string,
  token?: string,
  surface: Surface = DEFAULT_SURFACE,
): Promise<void> {
  const cookieStore = await cookies();
  const opts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: CART_TOKEN_MAX_AGE,
  };

  cookieStore.set(getCartIdCookieName(surface), id, opts);
  if (token) {
    cookieStore.set(getCartCookieName(surface), token, opts);
  }
}

export async function clearCartCookies(
  surface: Surface = DEFAULT_SURFACE,
): Promise<void> {
  const cookieStore = await cookies();
  const opts = { maxAge: -1, path: "/" };
  cookieStore.set(getCartCookieName(surface), "", opts);
  cookieStore.set(getCartIdCookieName(surface), "", opts);
}

/**
 * Clear the cart cookies for every surface. Used on logout / account deletion,
 * where leaving a wholesale cart cookie behind would leak it into the next
 * session.
 */
export async function clearAllCartCookies(): Promise<void> {
  await Promise.all(SURFACES.map((surface) => clearCartCookies(surface)));
  const cookieStore = await cookies();
  for (const surface of SURFACES) {
    cookieStore.set(getReplacedCartCookieName(surface), "", {
      maxAge: -1,
      path: "/",
    });
  }
}

// --- Access Token (JWT) ---

export async function getAccessToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(getAccessTokenCookieName())?.value;
}

/**
 * The customer JWT while it is still live, or undefined for a guest or an
 * expired token. Send it on read-only requests whose answer depends on who
 * the buyer is (products, filters, search, listings): the Store API narrows
 * them to the customer's catalogs and prices them for the customer.
 *
 * The cookie outlives the JWT (7-day cookie vs 1-hour JWT), and these reads
 * render in Server Components, where the token can't be refreshed. An expired
 * token reads as a guest rather than failing the whole page with a 401; the
 * client refreshes the session on mount and re-renders with the live token.
 *
 * Not for requests that must act as the customer (cart, checkout, account):
 * use `getAccessToken` with `withAuthRefresh`, which renews the token.
 */
export async function getLiveAccessToken(): Promise<string | undefined> {
  const token = await getAccessToken();
  if (!token) return undefined;

  // A link prefetch renders with the request's cookies but must not read the
  // clock, so it stops here for a signed-in customer. Guests never get here.
  await io();
  return liveAccessToken(token);
}

export async function setAccessToken(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(getAccessTokenCookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
}

export async function clearAccessToken(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(getAccessTokenCookieName(), "", {
    maxAge: -1,
    path: "/",
  });
}

// --- Refresh Token ---

function getRefreshTokenCookieName(): string {
  return DEFAULT_REFRESH_TOKEN_COOKIE;
}

export async function getRefreshToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(getRefreshTokenCookieName())?.value;
}

export async function setRefreshToken(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(getRefreshTokenCookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });
}

/** Forgets the refresh token, and the companies noted for its customer. */
export async function clearRefreshToken(): Promise<void> {
  const cookieStore = await cookies();
  const opts = { maxAge: -1, path: "/" };
  cookieStore.set(getRefreshTokenCookieName(), "", opts);
  cookieStore.set(BLOCKED_COMPANIES_COOKIE, "", opts);
}

// --- Companies that can't trade ---

const BLOCKED_COMPANIES_COOKIE = "_spree_blocked_companies";
const NO_BLOCKED_COMPANIES = "none";

/**
 * The customer's companies that could not trade when they were last looked at,
 * by id, or undefined when they never were (`company-access.ts`).
 */
export async function getBlockedCompanies(): Promise<string[] | undefined> {
  const cookieStore = await cookies();
  const value = cookieStore.get(BLOCKED_COMPANIES_COOKIE)?.value;
  if (!value) return undefined;
  return value === NO_BLOCKED_COMPANIES ? [] : value.split(",");
}

export async function setBlockedCompanies(ids: string[]): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    BLOCKED_COMPANIES_COOKIE,
    ids.join(",") || NO_BLOCKED_COMPANIES,
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_MAX_AGE,
    },
  );
}

// --- A company still to be registered ---

const COMPANY_DRAFT_COOKIE = "_spree_company_draft";
// Longer than the emailed link works, to leave time to sign in after it.
const COMPANY_DRAFT_MAX_AGE = 60 * 60 * 24 * 2; // 2 days

/**
 * What a new customer entered about their company, kept while the store waits
 * for them to confirm their email: until then nobody can register it. Scripts
 * can't read it, and `getCompanyDraft` gives it to that customer alone.
 *
 * @returns whether it was kept. Too long an answer doesn't fit a cookie.
 */
export async function setCompanyDraft(draft: CompanyDraft): Promise<boolean> {
  const value = encodeCompanyDraft(draft);
  if (!value) return false;
  const cookieStore = await cookies();
  cookieStore.set(COMPANY_DRAFT_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COMPANY_DRAFT_MAX_AGE,
  });
  return true;
}

/** The company this customer has yet to register, if this browser kept one. */
export async function getCompanyDraft(
  customerId: string,
): Promise<CompanyDraft | null> {
  const cookieStore = await cookies();
  const draft = decodeCompanyDraft(
    cookieStore.get(COMPANY_DRAFT_COOKIE)?.value,
  );
  return draft?.customerId === customerId ? draft : null;
}

/** Whether this browser keeps a company somebody has yet to register. */
export async function hasCompanyDraft(): Promise<boolean> {
  return (await cookies()).has(COMPANY_DRAFT_COOKIE);
}

export async function clearCompanyDraft(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COMPANY_DRAFT_COOKIE, "", { maxAge: -1, path: "/" });
}

// --- Cart Options (combined cart + access tokens for cart/checkout/payment actions) ---

export async function getCartOptions(
  surface: Surface = DEFAULT_SURFACE,
  cartId?: string,
): Promise<{
  spreeToken: string | undefined;
  token: string | undefined;
  buyerIp?: string;
  locale?: LocaleCode;
}> {
  const spreeToken = await getCartToken(surface, cartId);
  const token = await getAccessToken();
  // The shopper's language, so the messages Spree writes (checkout
  // requirements, errors) and line item names come back translated. Not the
  // country: on a cart it would pick the market and currency.
  const { locale } = await getLocaleOptions();
  return { ...(await getBuyerIpOptions()), spreeToken, token, locale };
}

// --- Cart ID (required) ---

export const CART_MISMATCH_MESSAGE =
  "This page shows a cart this browser no longer has open. Reload the page to continue with your current cart.";

/**
 * Whether this browser's cart cookie names a cart other than `cartId`. A
 * browser with no cart cookie holds no other cart.
 */
export async function holdsAnotherCart(
  surface: Surface,
  cartId: string,
): Promise<boolean> {
  const held = await getCartId(surface);
  return Boolean(held) && held !== cartId;
}

/**
 * The cart this browser holds for the surface. Pass `expected`, the cart a
 * page shows, from a checkout write: a tab left open on one cart must not
 * write to another one this browser took over since, such as an agent's cart
 * from its checkout link.
 */
export async function requireCartId(
  surface: Surface = DEFAULT_SURFACE,
  expected?: string,
): Promise<string> {
  const cartId = await resolveCartId(surface, expected === undefined);
  if (expected !== undefined && cartId !== expected) {
    throw new Error(CART_MISMATCH_MESSAGE);
  }
  return cartId;
}

/**
 * `adopt` stores a cart found on the customer's account as this browser's. A
 * checkout write only checks its page's cart, and its late answer must not
 * overwrite a cart taken over meanwhile.
 */
async function resolveCartId(
  surface: Surface,
  adopt: boolean,
): Promise<string> {
  const cartId = await getCartId(surface);
  // Reject a cookie that was cross-written with the other surface's cart id
  // (pre-channel-scoped-listing poisoning); fall through to re-resolve cleanly.
  if (cartId && !(await isPoisonedDtcCartId(cartId, surface))) {
    return cartId;
  }

  // Authenticated user without a (valid) cart ID cookie — resolve via
  // carts.list() through the surface's client. carts.list is channel-scoped on
  // the backend, so it only returns carts for this surface's channel.
  const token = await getAccessToken();
  if (token) {
    const { getClientForSurface } = await import("./config");
    const response = await getClientForSurface(surface).carts.list({ token });
    if (response.data.length > 0) {
      const cart = response.data[0];
      if (adopt) await setCartCookies(cart.id, cart.token, surface);
      return cart.id;
    }
  }

  throw new Error("No cart found");
}

/**
 * Backstop for DTC cookies poisoned before channel-scoped listing existed: the
 * poison only ever flowed wholesale→DTC (the DTC list fallback adopted the
 * user's only cart, a wholesale one, into the DTC cookie). So on the DTC
 * surface, a cart-id cookie equal to the wholesale cookie's cart id is always
 * the poison and must be dropped. Directional on purpose — never drops the
 * wholesale surface's legitimate cart; the channel_id guard handles the
 * wholesale side. Single source of truth for this check — cart.ts and the
 * requireCartId path both import it rather than re-implementing it.
 */
export async function isPoisonedDtcCartId(
  cartId: string,
  surface: Surface,
): Promise<boolean> {
  if (surface !== "dtc") return false;
  const wholesaleCartId = await getCartId("wholesale");
  return Boolean(wholesaleCartId) && wholesaleCartId === cartId;
}
