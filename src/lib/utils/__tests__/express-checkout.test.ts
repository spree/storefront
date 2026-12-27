import type { Cart } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { CUSTOM_FIELD_REQUIRED } from "@/lib/utils/custom-fields";
import {
  canOfferExpressCheckout,
  hasPayableTotal,
} from "@/lib/utils/express-checkout";

// Only the money fields hasPayableTotal reads; cast keeps the fixture minimal.
const cart = (total: string | null, itemTotal: string | null = null): Cart =>
  ({ total, item_total: itemTotal }) as unknown as Cart;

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
            { code: CUSTOM_FIELD_REQUIRED, field: "order_po", step: "payment" },
          ],
        }),
      ),
    ).toBe(false);
  });
});

describe("hasPayableTotal", () => {
  it("is true for a positive total", () => {
    expect(hasPayableTotal(cart("19.99"))).toBe(true);
  });

  it("falls back to item_total when total is null", () => {
    expect(hasPayableTotal(cart(null, "5.00"))).toBe(true);
  });

  it("is false when both total and item_total are null (prices hidden)", () => {
    expect(hasPayableTotal(cart(null, null))).toBe(false);
  });

  it("is false for a zero total", () => {
    expect(hasPayableTotal(cart("0.00"))).toBe(false);
  });

  it("is false for a non-numeric total", () => {
    expect(hasPayableTotal(cart("abc"))).toBe(false);
  });
});
