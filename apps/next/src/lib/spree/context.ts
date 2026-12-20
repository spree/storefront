import type {
  CartTokenChange,
  StorefrontContext,
  WithCartTokens,
} from "@spree/storefront/context";
import { unstable_rethrow } from "next/navigation";
import { getBuyerIpOptions } from "./buyer-ip";
import { getClientForSurface } from "./config";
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
 * Persists the token change a package result carries and returns the result
 * without it. The cart token is an httpOnly cookie, so it must never reach
 * the browser in an action's response.
 */
export async function settleCartTokens<T extends WithCartTokens>(
  surface: Surface,
  result: T,
  options?: { bestEffort?: boolean },
): Promise<WithoutCartTokens<T>> {
  const { tokens, ...rest } = result;
  await persistCartTokens(surface, tokens, options);
  return rest as WithoutCartTokens<T>;
}
