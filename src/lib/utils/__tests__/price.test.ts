import type { Product, Variant } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { initialVariant, lineItemAmount } from "../price";

describe("lineItemAmount", () => {
  it("multiplies price by quantity, ignoring tax and discounts", () => {
    expect(lineItemAmount({ price: "19.99", quantity: 3 })).toBe("59.97");
  });

  it("keeps extra decimals for display rounding", () => {
    expect(lineItemAmount({ price: "19.9990", quantity: 3 })).toBe("59.9970");
  });

  it("is null when the price is hidden", () => {
    expect(lineItemAmount({ price: null, quantity: 2 })).toBeNull();
  });
});

describe("initialVariant", () => {
  const variant = (id: string, purchasable = true) =>
    ({ id, purchasable }) as Variant;
  const small = variant("variant_s");
  const medium = variant("variant_m");
  const soldOut = variant("variant_l", false);
  const product = {
    default_variant: small,
    variants: [small, medium, soldOut],
  } as Pick<Product, "default_variant" | "variants">;

  it("opens on the default variant", () => {
    expect(initialVariant(product)).toBe(small);
  });

  it("opens on the variant a link asks for", () => {
    expect(initialVariant(product, "variant_m")).toBe(medium);
  });

  it("opens on a linked variant that cannot be bought", () => {
    expect(initialVariant(product, "variant_l")).toBe(soldOut);
  });

  it.each([
    ["an unknown id", "variant_gone"],
    ["an empty id", ""],
  ])("ignores %s", (_case, id) => {
    expect(initialVariant(product, id)).toBe(small);
  });

  it("falls back to the first variant that can be bought", () => {
    expect(
      initialVariant({ variants: [soldOut, medium] }, "variant_gone"),
    ).toBe(medium);
  });
});
