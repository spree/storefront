import type { Cart } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { canOfferExpressCheckout } from "@/lib/utils/express-checkout";

describe("canOfferExpressCheckout", () => {
  const stripe = {
    type: "stripe",
    public_preferences: { publishable_key: "pk_test_123" },
  };
  const offerable = (overrides: Partial<Record<string, unknown>> = {}) =>
    ({
      total: "19.99",
      item_total: "19.99",
      payment_methods: [stripe],
      requirements: [],
      ...overrides,
    }) as unknown as Cart;

  it("is true for a payable cart with a Stripe method that has a key", () => {
    expect(canOfferExpressCheckout(offerable())).toBe(true);
  });

  it("is false without a payable total", () => {
    expect(
      canOfferExpressCheckout(offerable({ total: null, item_total: null })),
    ).toBe(false);
  });

  it("is false when no Stripe method carries a publishable key", () => {
    expect(
      canOfferExpressCheckout(
        offerable({
          payment_methods: [{ ...stripe, public_preferences: {} }],
        }),
      ),
    ).toBe(false);
  });

  it("is false while the cart awaits order fields the shopper must fill", () => {
    expect(
      canOfferExpressCheckout(
        offerable({
          requirements: [
            {
              code: "custom_field_required",
              field: "order_po",
              step: "payment",
            },
          ],
        }),
      ),
    ).toBe(false);
  });
});
