import { describe, expect, it } from "vitest";
import {
  isQuantityAllowed,
  isRestricted,
  NO_QUANTITY_RULE,
  quantityAtLeast,
  quantityAtMost,
  quantityInCart,
  quantityRule,
} from "@/lib/quantity-rules";

/** The first quantities a stepper offers, going up from nothing. */
function offered(
  minimum: number,
  multiple: number,
  alreadyInCart = 0,
): number[] {
  const rule = { minimum, multiple };
  const quantities = [quantityAtLeast(rule, 1, alreadyInCart)];
  while (quantities.length < 4) {
    const last = quantities[quantities.length - 1];
    quantities.push(quantityAtLeast(rule, last + 1, alreadyInCart));
  }
  return quantities;
}

describe("quantity rules", () => {
  it.each([
    { minimum: 1, multiple: 1, expected: [1, 2, 3, 4] },
    { minimum: 10, multiple: 1, expected: [10, 11, 12, 13] },
    { minimum: 48, multiple: 24, expected: [48, 72, 96, 120] },
    // Spree counts the steps from a stated minimum, not from zero.
    { minimum: 50, multiple: 24, expected: [50, 74, 98, 122] },
    { minimum: 3, multiple: 5, expected: [3, 8, 13, 18] },
    // Without a minimum the first quantity is one pack.
    { minimum: 1, multiple: 5, expected: [5, 10, 15, 20] },
  ])(
    "offers $expected for at least $minimum in steps of $multiple",
    ({ minimum, multiple, expected }) => {
      expect(offered(minimum, multiple)).toEqual(expected);
    },
  );

  it("counts what the cart already holds of the variant", () => {
    // 48 in the cart: any 24 more is fine.
    expect(offered(48, 24, 48)).toEqual([24, 48, 72, 96]);
    // 50 in the cart: another 50 would make 100, which Spree refuses.
    expect(offered(50, 24, 50)).toEqual([24, 48, 72, 96]);
    expect(isQuantityAllowed({ minimum: 50, multiple: 24 }, 50, 50)).toBe(
      false,
    );
    // Below the minimum, the next add has to reach it.
    expect(offered(48, 24, 10)).toEqual([38, 62, 86, 110]);
  });

  it("steps down to the lowest quantity and no further", () => {
    const rule = { minimum: 48, multiple: 24 };
    expect(quantityAtMost(rule, 95)).toBe(72);
    expect(quantityAtMost(rule, 71)).toBe(48);
    expect(quantityAtMost(rule, 47)).toBeNull();
    expect(quantityAtMost(NO_QUANTITY_RULE, 0)).toBeNull();
    // Another line meets the rule alone, but this one cannot hold zero.
    expect(quantityAtMost(rule, 23, 48)).toBeNull();
  });

  it("tells an allowed quantity from one that is not", () => {
    const rule = { minimum: 48, multiple: 24 };
    expect(isQuantityAllowed(rule, 72)).toBe(true);
    expect(isQuantityAllowed(rule, 60)).toBe(false);
    expect(isQuantityAllowed(rule, 24)).toBe(false);
    expect(isQuantityAllowed(NO_QUANTITY_RULE, 0)).toBe(false);
  });

  it("reads the rule from a variant, and none from a missing one", () => {
    const rule = quantityRule({
      minimum_order_quantity: 48,
      order_multiple: 24,
    });
    expect(rule).toEqual({ minimum: 48, multiple: 24 });
    expect(isRestricted(rule)).toBe(true);
    expect(quantityRule(null)).toEqual(NO_QUANTITY_RULE);
    expect(isRestricted(NO_QUANTITY_RULE)).toBe(false);
  });

  it("adds up a variant's lines, leaving out the one being changed", () => {
    const items = [
      { id: "li_1", variant_id: "variant_a", quantity: 24 },
      { id: "li_2", variant_id: "variant_b", quantity: 5 },
      { id: "li_3", variant_id: "variant_a", quantity: 48 },
    ];
    expect(quantityInCart(items, "variant_a")).toBe(72);
    expect(quantityInCart(items, "variant_a", "li_1")).toBe(48);
    expect(quantityInCart(undefined, "variant_a")).toBe(0);
  });
});
