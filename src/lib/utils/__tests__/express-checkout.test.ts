import type { Cart, Fulfillment } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  buildShippingRateMap,
  deliveryRateSelections,
  hasPayableTotal,
  sheetAmount,
} from "@/lib/utils/express-checkout";

// Only the money fields hasPayableTotal reads; cast keeps the fixture minimal.
const cart = (total: string | null, itemTotal: string | null = null): Cart =>
  ({ total, item_total: itemTotal }) as unknown as Cart;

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
