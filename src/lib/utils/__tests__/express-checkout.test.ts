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

  it.each(["custom_field_required", "delivery_date_too_soon"])(
    "is false while an order field needs the shopper (%s)",
    (code) => {
      expect(
        canOfferExpressCheckout(
          offerable({
            requirements: [
              { code, field: "checkout.delivery_date", step: "payment" },
            ],
          }),
        ),
      ).toBe(false);
    },
  );

  it("is true while the cart lacks only what a wallet brings", () => {
    expect(
      canOfferExpressCheckout(
        offerable({
          requirements: [
            { code: "email_required", field: "email", step: "address" },
            {
              code: "ship_address_required",
              field: "ship_address",
              step: "address",
            },
            {
              code: "delivery_method_required",
              field: "delivery_method",
              step: "delivery",
            },
            { code: "payment_required", field: "payment", step: "payment" },
          ],
        }),
      ),
    ).toBe(true);
  });
});
