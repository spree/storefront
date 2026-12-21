// The express checkout actions' own work: the token change, the cache tags
// and the result shape. The steps themselves are tested in packages/storefront.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkout, settleCartTokens } = vi.hoisted(() => ({
  checkout: {
    resolveExpressShipping: vi.fn(),
    selectExpressRates: vi.fn(),
    prepareExpressPayment: vi.fn(),
    finalizeExpressCheckout: vi.fn(),
  },
  settleCartTokens: vi.fn(
    async (_surface: string, { tokens: _tokens, ...rest }, _options?: object) =>
      rest,
  ),
}));

vi.mock("@spree/storefront/checkout", () => checkout);
vi.mock("@/lib/spree", () => ({
  cacheTagSuffix: () => "",
  getStorefrontContext: vi.fn(async (surface: string) => ({ surface })),
  settleCartTokens,
  // Hands the settled result to settleCartTokens, as the real helper does.
  settleCartCall: async (
    surface: string,
    call: Promise<object>,
    options?: object,
  ) =>
    options
      ? settleCartTokens(surface, await call, options)
      : settleCartTokens(surface, await call),
}));
vi.mock("../checkout", () => ({
  resolveSurfaceForCart: vi.fn().mockResolvedValue("dtc"),
  resolveSurfaceForCheckoutWrite: vi.fn().mockResolvedValue("dtc"),
}));
vi.mock("../payment", () => ({ createCheckoutPaymentSession: vi.fn() }));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { updateTag } from "next/cache";
import {
  expressCheckoutCreateSession,
  expressCheckoutFinalize,
  expressCheckoutResolveShipping,
  expressCheckoutSelectRates,
} from "@/lib/data/express-checkout-flow";
import { createCheckoutPaymentSession } from "@/lib/data/payment";

const cart = { id: "cart-1" };

describe("express checkout actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves shipping and invalidates checkout", async () => {
    checkout.resolveExpressShipping.mockResolvedValue({
      cart,
      tokens: { type: "set", cartId: "cart-1", spreeToken: "secret" },
    });
    const address = {
      city: "Berlin",
      postal_code: "10115",
      country_code: "DE",
    };

    const result = await expressCheckoutResolveShipping(
      "cart-1",
      address as never,
    );

    expect(checkout.resolveExpressShipping).toHaveBeenCalledWith(
      { surface: "dtc" },
      "cart-1",
      address,
    );
    expect(updateTag).toHaveBeenCalledWith("checkout");
    expect(result).toEqual({ success: true, cart });
  });

  it("invalidates checkout even when a step fails after writing", async () => {
    checkout.selectExpressRates.mockRejectedValue(new Error("Rate gone"));

    const result = await expressCheckoutSelectRates("cart-1", []);

    expect(updateTag).toHaveBeenCalledWith("checkout");
    expect(result).toEqual({ success: false, error: "Rate gone" });
  });

  it("invalidates the cart too once the order is placed", async () => {
    const order = { id: "or_1" };
    checkout.finalizeExpressCheckout.mockResolvedValue({
      success: true,
      order,
      staleCart: true,
    });

    const result = await expressCheckoutFinalize("cart-1", "session-1");

    expect(updateTag).toHaveBeenCalledWith("cart");
    expect(result).toEqual({ success: true, order });
  });

  it("opens the session with the wallet's Stripe payment method", async () => {
    await expressCheckoutCreateSession("cart-1", "pm-1", "pm_wallet");

    expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
      "cart-1",
      "pm-1",
      {
        stripe_payment_method_id: "pm_wallet",
      },
    );
  });
});
