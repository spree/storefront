import type { Cart, Fulfillment } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { CUSTOM_FIELD_REQUIRED } from "@/lib/utils/custom-fields";
import {
  buildShippingRateMap,
  canOfferExpressCheckout,
  deliveryRateSelections,
  hasPayableTotal,
  sheetAmount,
  toStripeAmount,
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

const rate = (
  id: string,
  methodId: string,
  cost: string | null,
  selected = false,
) => ({
  id,
  delivery_method_id: methodId,
  name: `Method ${methodId}`,
  cost,
  selected,
});
const fulfillment = (id: string, rates: ReturnType<typeof rate>[]) =>
  ({ id, delivery_rates: rates }) as unknown as Fulfillment;

describe("buildShippingRateMap", () => {
  it("leaves out a delivery method that has a rate without a price", () => {
    const { shippingRates, methodIds } = buildShippingRateMap(
      [
        fulfillment("ful_1", [
          rate("r1", "dm_1", "5.00"),
          rate("r2", "dm_2", "9.00"),
        ]),
        fulfillment("ful_2", [
          rate("r3", "dm_1", "2.50"),
          rate("r4", "dm_2", null),
        ]),
      ],
      false,
      "USD",
    );

    expect(shippingRates).toEqual([
      { id: "dm_1", displayName: "Method dm_1", amount: 750 },
    ]);
    expect([...methodIds]).toEqual([["dm_1", "dm_1"]]);
  });

  it("puts the delivery method the cart has selected first", () => {
    const { shippingRates } = buildShippingRateMap(
      [
        fulfillment("ful_1", [
          rate("r1", "dm_pickup", "0.00"),
          rate("r2", "dm_standard", "5.00", true),
          rate("r3", "dm_express", "15.00"),
        ]),
      ],
      false,
      "USD",
    );

    expect(shippingRates.map((r) => r.id)).toEqual([
      "dm_standard",
      "dm_pickup",
      "dm_express",
    ]);
  });

  it("maps a Google Pay rate id back to its delivery method", () => {
    const { shippingRates, methodIds } = buildShippingRateMap(
      [fulfillment("ful_1", [rate("r1", "dm_1", "5.00", true)])],
      true,
      "USD",
    );

    expect(shippingRates[0].id).toMatch(/^dm_1-/);
    expect(methodIds.get(shippingRates[0].id)).toBe("dm_1");
  });
});

describe("deliveryRateSelections", () => {
  it("selects the method's rate on every fulfillment that quotes it", () => {
    expect(
      deliveryRateSelections(
        [
          fulfillment("ful_1", [
            rate("r1", "dm_1", "5.00"),
            rate("r2", "dm_2", "9.00"),
          ]),
          fulfillment("ful_2", [rate("r3", "dm_2", "2.50")]),
        ],
        "dm_2",
      ),
    ).toEqual([
      { fulfillmentId: "ful_1", rateId: "r2" },
      { fulfillmentId: "ful_2", rateId: "r3" },
    ]);
  });
});

describe("sheetAmount", () => {
  it("adds fees and the delivery the cart holds to its line items", () => {
    const order = {
      currency: "USD",
      item_total: "20.00",
      discount_total: "-2.00",
      additional_tax_total: "1.60",
      fee_total: "3.00",
      delivery_total: "15.00",
    } as unknown as Cart;

    expect(sheetAmount(order)).toBe(3760);
  });
});

describe("toStripeAmount", () => {
  it.each([
    ["USD", "9.99", 999],
    ["USD", "-2.00", -200],
    ["JPY", "500.0", 500],
    ["KWD", "9.990", 9990],
    ["BHD", "1.25", 1250],
    ["UGX", "5000.0", 500000],
    ["ISK", "1500.0", 150000],
  ] as const)("sends %s %s as %i", (currency, amount, expected) => {
    expect(toStripeAmount(amount, currency)).toBe(expected);
  });

  it("refuses an amount that is not a number", () => {
    expect(() => toStripeAmount("abc", "USD")).toThrow(TypeError);
  });
});

describe("a wallet sheet in a three-decimal currency", () => {
  it("shows the cart's full total and delivery price", () => {
    const order = {
      currency: "KWD",
      item_total: "12.500",
      discount_total: "-1.250",
      delivery_total: "2.000",
    } as unknown as Cart;

    expect(sheetAmount(order)).toBe(13250);
    expect(
      buildShippingRateMap(
        [fulfillment("ful_1", [rate("r1", "dm_1", "2.000", true)])],
        false,
        "KWD",
      ).shippingRates[0].amount,
    ).toBe(2000);
  });
});
