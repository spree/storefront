import type { LocaleCode } from "@spree/sdk";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { BuyingCompany } from "@/lib/companies";
import { getBuyerIpOptions } from "./buyer-ip";
import { getConfig } from "./config";
import { liveAccessToken } from "./jwt";
import { getLocaleOptions } from "./locale";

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

function getCartCookieName(): string {
  try {
    return getConfig().cartCookieName ?? DEFAULT_CART_COOKIE;
  } catch {
    return DEFAULT_CART_COOKIE;
  }
}

function getCartIdCookieName(): string {
  return `${getCartCookieName()}_id`;
}

function getReplacedCartCookieName(): string {
  return `${getCartCookieName()}_replaced`;
}

export function getAccessTokenCookieName(): string {
  try {
    return getConfig().accessTokenCookieName ?? DEFAULT_ACCESS_TOKEN_COOKIE;
  } catch {
    return DEFAULT_ACCESS_TOKEN_COOKIE;
  }
}

// --- Cart Cookies (token + ID always managed together) ---

/**
 * This browser's cart token. Pass `cartId` to finish the checkout of that
 * cart: when an agent's cart replaced it meanwhile, this is the replaced
 * cart's token (see `keepReplacedCart`).
 */
export async function getCartToken(
  cartId?: string,
): Promise<string | undefined> {
  const cookieStore = await cookies();
  if (cartId && cookieStore.get(getCartIdCookieName())?.value !== cartId) {
    const replaced = (await getReplacedCarts()).find(([id]) => id === cartId);
    if (replaced) return replaced[1];
  }
  return cookieStore.get(getCartCookieName())?.value;
}

/** The carts replaced in this browser lately, newest first, as [id, token]. */
async function getReplacedCarts(): Promise<string[][]> {
  const cookieStore = await cookies();
  const value = cookieStore.get(getReplacedCartCookieName())?.value;
  return (value?.split(",") ?? [])
    .map((entry) => entry.split(":"))
    .filter(([id, token]) => id && token);
}

/**
 * Remembers the cart this browser holds before `nextCartId` replaces it. A
 * guest may be paying for it on a payment provider's page, and only its token
 * can confirm that payment when they come back.
 */
export async function keepReplacedCart(nextCartId: string): Promise<void> {
  const [id, token] = [await getCartId(), await getCartToken()];
  if (!id || !token || id === nextCartId) return;
  const earlier = (await getReplacedCarts()).filter(
    ([earlierId]) => earlierId !== id,
  );
  const kept = [[id, token], ...earlier].slice(0, MAX_REPLACED_CARTS);
  const cookieStore = await cookies();
  const value = kept.map((entry) => entry.join(":")).join(",");
  cookieStore.set(getReplacedCartCookieName(), value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: REPLACED_CART_MAX_AGE,
  });
}

export async function getCartId(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(getCartIdCookieName())?.value;
}

export async function setCartCookies(
  id: string,
  token?: string,
): Promise<void> {
  const cookieStore = await cookies();
  const opts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: CART_TOKEN_MAX_AGE,
  };

  cookieStore.set(getCartIdCookieName(), id, opts);
  if (token) {
    cookieStore.set(getCartCookieName(), token, opts);
  }
}

export async function clearCartCookies(): Promise<void> {
  const cookieStore = await cookies();
  const opts = { maxAge: -1, path: "/" };
  cookieStore.set(getCartCookieName(), "", opts);
  cookieStore.set(getCartIdCookieName(), "", opts);
}

/**
 * Forget this browser's cart and the ones it replaced. Used on logout and
 * account deletion, so none of them leaks into the next session.
 */
export async function clearAllCartCookies(): Promise<void> {
  await clearCartCookies();
  const cookieStore = await cookies();
  cookieStore.set(getReplacedCartCookieName(), "", { maxAge: -1, path: "/" });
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

/**
 * Who a catalog read is for: the customer's live JWT, and the company they
 * chose to buy for. Its fields are the SDK's options of the same names.
 */
export interface CatalogBuyer {
  token: string;
  company?: string;
}

/**
 * The buyer to send with a read that depends on them, or undefined for a
 * guest. The company is left out unless the customer chose one, so everyone
 * else keeps the cache entries they had. See `getLiveAccessToken`.
 */
export async function getCatalogBuyer(): Promise<CatalogBuyer | undefined> {
  const token = await getLiveAccessToken();
  if (!token) return undefined;
  const company = await getBuyingCompanyId();
  return company ? { token, company } : { token };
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

/** Forgets the refresh token, and what was noted about its customer's companies. */
export async function clearRefreshToken(): Promise<void> {
  const cookieStore = await cookies();
  const opts = { maxAge: -1, path: "/" };
  cookieStore.set(getRefreshTokenCookieName(), "", opts);
  cookieStore.set(BLOCKED_COMPANIES_COOKIE, "", opts);
  cookieStore.set(BUYING_NOTE_COOKIE, "", opts);
  cookieStore.set(BUYING_COMPANY_COOKIE, "", opts);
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

// --- The company the store is browsed for ---

const BUYING_COMPANY_COOKIE = "_spree_buying_company";
const BUYING_NOTE_COOKIE = "_spree_buying_note";
/** Before the id of a company Spree refused. */
const REFUSED = "!";

const BUYING_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: REFRESH_TOKEN_MAX_AGE,
};

/** Reads the cookie's value. For the proxy, which has the request's cookies. */
export function parseBuyingCompany(
  value: string | undefined,
): BuyingCompany | null {
  if (!value) return null;
  const refused = value.startsWith(REFUSED);
  const id = refused ? value.slice(REFUSED.length) : value;
  // The browser can send anything; an id is all that may go into a header.
  return /^[\w-]{1,64}$/.test(id) ? { id, refused } : null;
}

export { BUYING_COMPANY_COOKIE };

/**
 * The company the customer chose to buy for, a copy of the cart's
 * (`buying-company.ts`). Never proof of anything: Spree checks it each time.
 */
export async function getBuyingCompany(): Promise<BuyingCompany | null> {
  const cookieStore = await cookies();
  return parseBuyingCompany(cookieStore.get(BUYING_COMPANY_COOKIE)?.value);
}

/** The id to send with a read, unless Spree has refused it. */
export async function getBuyingCompanyId(): Promise<string | undefined> {
  const company = await getBuyingCompany();
  return company && !company.refused ? company.id : undefined;
}

export async function setBuyingCompany(
  company: BuyingCompany | null,
): Promise<void> {
  const cookieStore = await cookies();
  if (!company) {
    cookieStore.set(BUYING_COMPANY_COOKIE, "", { maxAge: -1, path: "/" });
    return;
  }
  cookieStore.set(
    BUYING_COMPANY_COOKIE,
    `${company.refused ? REFUSED : ""}${company.id}`,
    BUYING_COOKIE_OPTIONS,
  );
}

/** What `buyingNote` said of the customer's choices when last looked at. */
export async function getBuyingNote(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(BUYING_NOTE_COOKIE)?.value || undefined;
}

export async function setBuyingNote(note: string | null): Promise<void> {
  const cookieStore = await cookies();
  if (note === null) {
    cookieStore.set(BUYING_NOTE_COOKIE, "", { maxAge: -1, path: "/" });
    return;
  }
  cookieStore.set(BUYING_NOTE_COOKIE, note, BUYING_COOKIE_OPTIONS);
}

// --- Cart Options (combined cart + access tokens for cart/checkout/payment actions) ---

export async function getCartOptions(cartId?: string): Promise<{
  spreeToken: string | undefined;
  token: string | undefined;
  buyerIp?: string;
  locale?: LocaleCode;
}> {
  const spreeToken = await getCartToken(cartId);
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
export async function holdsAnotherCart(cartId: string): Promise<boolean> {
  const held = await getCartId();
  return Boolean(held) && held !== cartId;
}

/**
 * The cart this browser holds. Pass `expected`, the cart a
 * page shows, from a checkout write: a tab left open on one cart must not
 * write to another one this browser took over since, such as an agent's cart
 * from its checkout link.
 */
export async function requireCartId(expected?: string): Promise<string> {
  const cartId = await resolveCartId(expected === undefined);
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
async function resolveCartId(adopt: boolean): Promise<string> {
  const cartId = await getCartId();
  if (cartId) return cartId;

  // Authenticated user without a cart ID cookie — resolve via
  // carts.list(), which only returns carts of this storefront's channel.
  const token = await getAccessToken();
  if (token) {
    const { getClient } = await import("./config");
    const response = await getClient().carts.list({ token });
    if (response.data.length > 0) {
      const cart = response.data[0];
      if (adopt) await setCartCookies(cart.id, cart.token);
      return cart.id;
    }
  }

  throw new Error("No cart found");
}
