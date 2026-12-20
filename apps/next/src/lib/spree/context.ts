import type { RequestOptions } from "@spree/sdk";
import {
  type CartTokenChange,
  cartTokensOf,
  type StorefrontContext,
  type WithCartTokens,
} from "@spree/storefront/context";
import { unstable_rethrow } from "next/navigation";
import { getBuyerIpOptions } from "./buyer-ip";
import { getClient, getClientForSurface } from "./config";
import {
  clearCartCookies,
  getAccessToken,
  getCartId,
  getCartToken,
  isPoisonedDtcCartId,
  setCartCookies,
} from "./cookies";
import { getLocaleOptions } from "./locale";
import { DEFAULT_SURFACE, type Surface } from "./surface";

/**
 * The request context `@spree/storefront` functions take, built from this
 * request's cookies and headers for a surface.
 *
 * A DTC cart-id cookie poisoned with the wholesale cart's id (see
 * `isPoisonedDtcCartId`) is left out, as if there were no cart, and dropped
 * where cookies can be written.
 */
export async function getStorefrontContext(
  surface: Surface = DEFAULT_SURFACE,
): Promise<StorefrontContext> {
  const [cartIdCookie, spreeToken, token, { locale, country }, buyerIp] =
    await Promise.all([
      getCartId(surface),
      getCartToken(surface),
      getAccessToken(),
      getLocaleOptions(),
      getBuyerIpOptions(),
    ]);

  let cartId = cartIdCookie;
  if (cartId && (await isPoisonedDtcCartId(cartId, surface))) {
    cartId = undefined;
    await persistCartTokens(surface, { type: "clear" }, { bestEffort: true });
  }

  return {
    client: getClientForSurface(surface),
    surface,
    locale,
    country,
    cartId,
    spreeToken,
    token,
    ...buyerIp,
    rethrow: unstable_rethrow,
  };
}

/**
 * The context for a customer account request on the storefront client, from
 * the options `withAuthRefresh` hands its callback: the (possibly renewed)
 * JWT and the buyer's IP address.
 */
export function customerContext(options: RequestOptions): StorefrontContext {
  return {
    client: getClient(),
    surface: DEFAULT_SURFACE,
    token: options.token,
    buyerIp: options.buyerIp,
    rethrow: unstable_rethrow,
  };
}

/**
 * Writes a cart token change a package function returned to the surface's
 * cart cookies. Cookies can only be written in Server Actions and Route
 * Handlers; `bestEffort` skips the write during a Server Component render
 * instead of failing it.
 */
export async function persistCartTokens(
  surface: Surface,
  change: CartTokenChange | undefined,
  { bestEffort = false }: { bestEffort?: boolean } = {},
): Promise<void> {
  if (!change) return;
  try {
    if (change.type === "clear") {
      await clearCartCookies(surface);
    } else {
      await setCartCookies(change.cartId, change.spreeToken, surface);
    }
  } catch (error) {
    if (!bestEffort) throw error;
  }
}

/** A result without its token change, for one member of a union at a time. */
export type WithoutCartTokens<T> = T extends unknown
  ? Omit<T, "tokens">
  : never;

/**
 * Blanks a cart's guest token. It is the same token the httpOnly cart cookie
 * holds, so a cart must never reach the browser with it. The SDK types it as
 * a required string, hence blank rather than removed.
 */
export function withoutGuestToken<T>(cart: T): T {
  if (cart && typeof cart === "object" && "token" in cart && cart.token) {
    return { ...cart, token: "" };
  }
  return cart;
}

/**
 * Persists the token change a package result carries and returns the result
 * without it, and without the guest token on its cart. The cart token is an
 * httpOnly cookie, so it must never reach the browser in an action's response
 * or a Server Component's props.
 */
export async function settleCartTokens<T extends WithCartTokens>(
  surface: Surface,
  result: T,
  options?: { bestEffort?: boolean },
): Promise<WithoutCartTokens<T>> {
  const { tokens, ...rest } = result;
  await persistCartTokens(surface, tokens, options);
  const settled = rest as WithoutCartTokens<T>;
  // `rest` is a fresh copy, so blanking its cart leaves the caller's alone.
  if ("cart" in settled) {
    Object.assign(settled, { cart: withoutGuestToken(settled.cart) });
  }
  return settled;
}

/**
 * Awaits a package call and settles its token change. When the call throws,
 * the change attached to the error (a cart created or adopted on the way) is
 * still written to the cookies before the error goes on.
 */
export async function settleCartCall<T extends WithCartTokens>(
  surface: Surface,
  call: Promise<T>,
  options?: { bestEffort?: boolean },
): Promise<WithoutCartTokens<T>> {
  let result: T;
  try {
    result = await call;
  } catch (error) {
    await persistCartTokens(surface, cartTokensOf(error), options);
    throw error;
  }
  return settleCartTokens(surface, result, options);
}
