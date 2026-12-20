import type { Client, CountryCode, LocaleCode } from "@spree/sdk";

/**
 * A storefront surface is a sales context backed by its own Spree sales
 * channel: `dtc` is the public storefront, `wholesale` the gated B2B portal.
 * Each has its own client (channel and publishable key) and its own cart, so
 * a customer can hold a cart on both at once.
 */
export type Surface = "dtc" | "wholesale";

/**
 * Everything a package function knows about the request it serves. The
 * framework builds it (from cookies, headers and configuration) and passes it
 * in; package functions never read cookies, headers or environment variables
 * themselves.
 */
export interface StorefrontContext {
  /** The Store API client for the surface: its channel and publishable key. */
  client: Client;
  surface: Surface;
  /** The shopper's language, so the messages Spree writes come back translated. */
  locale?: LocaleCode;
  /** The shopper's country, which picks the market (and currency) of a new cart. */
  country?: CountryCode;
  /** The surface's cart, when the shopper has one. */
  cartId?: string;
  /** The guest cart token, sent with every cart request. */
  spreeToken?: string;
  /** The customer JWT, when signed in. */
  token?: string;
  /** The shopper's IP address, which Spree passes to fraud checks and tax. */
  buyerIp?: string;
  /**
   * Called with every error a package function catches and turns into a
   * fallback, before it does so. A framework that signals with thrown errors
   * rethrows its own here (Next.js: `unstable_rethrow`).
   */
  rethrow?: (error: unknown) => void;
}

/**
 * How the cart a request should remember changed. Package functions never
 * store tokens: one that creates or adopts a cart returns `set`, one that
 * finds the remembered cart gone returns `clear`, and the caller writes that
 * to wherever it keeps them (cookies, for a web storefront).
 */
export type CartTokenChange =
  | { type: "set"; cartId: string; spreeToken?: string }
  | { type: "clear" };

/** A result that may carry a change to the remembered cart. */
export interface WithCartTokens {
  tokens?: CartTokenChange;
}

/** The context after a token change, for the calls that follow it. */
export function withCartTokens(
  context: StorefrontContext,
  change: CartTokenChange | undefined,
): StorefrontContext {
  if (!change) return context;
  if (change.type === "clear") {
    return { ...context, cartId: undefined, spreeToken: undefined };
  }
  return {
    ...context,
    cartId: change.cartId,
    // A cart without a token of its own leaves the one already remembered.
    spreeToken: change.spreeToken ?? context.spreeToken,
  };
}

const CART_TOKENS = Symbol.for("@spree/storefront/cart-tokens");

/**
 * Attaches a token change to an error a package function throws after the
 * remembered cart already changed (a cart it created, say), so the caller can
 * still write the change before it reports the error. Returns the error.
 */
export function attachCartTokens(
  error: unknown,
  change: CartTokenChange | undefined,
): unknown {
  if (change && typeof error === "object" && error !== null) {
    Object.defineProperty(error, CART_TOKENS, {
      value: change,
      configurable: true,
    });
  }
  return error;
}

/** The token change attached to an error a package function threw, if any. */
export function cartTokensOf(error: unknown): CartTokenChange | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  return (error as { [CART_TOKENS]?: CartTokenChange })[CART_TOKENS];
}

/** The later of two changes, which is the one that stands. */
export function latestCartTokens(
  earlier: CartTokenChange | undefined,
  later: CartTokenChange | undefined,
): CartTokenChange | undefined {
  return later ?? earlier;
}
