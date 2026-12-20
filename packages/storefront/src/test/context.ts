import type { Client } from "@spree/sdk";
import { vi } from "vitest";
import type { StorefrontContext } from "../context";

/**
 * A guest's context on the storefront surface, holding cart `cart-1`, with
 * the given overrides.
 */
export function testContext(
  client: object,
  overrides: Partial<StorefrontContext> = {},
): StorefrontContext {
  return {
    client: client as Client,
    surface: "dtc",
    locale: "en",
    country: "US",
    cartId: "cart-1",
    spreeToken: "order-token-123",
    rethrow: vi.fn(),
    ...overrides,
  };
}

/** The options every cart request of `testContext` sends. */
export const CART_OPTIONS = {
  spreeToken: "order-token-123",
  token: undefined,
  locale: "en",
};
