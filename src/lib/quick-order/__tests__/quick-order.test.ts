import type { Product, Variant } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  matchSku,
  parsePastedList,
  parseQuantity,
  suggestVariants,
  type VariantSuggestion,
  variantSuggestions,
} from "@/lib/quick-order";

describe("parsePastedList", () => {
  it.each([
    ["tabs", "TEE-1\t3\nTEE-2\t10"],
    ["commas", "TEE-1,3\nTEE-2, 10"],
    ["semicolons", "TEE-1;3\r\nTEE-2;10\r\n"],
    ["spaces", "TEE-1 3\n\n  TEE-2   10  "],
    ["quotes", '"TEE-1","3"\n"TEE-2","10"'],
  ])("reads rows separated by %s", (_name, text) => {
    expect(parsePastedList(text).rows).toEqual([
      { sku: "TEE-1", quantity: "3" },
      { sku: "TEE-2", quantity: "10" },
    ]);
  });

  it("leaves out a header, but never a row that only looks wrong", () => {
    for (const quantity of [
      "Qty",
      "Menge",
      "Cant.",
      "Qté",
      "Aantal",
      "ILOŚĆ",
    ]) {
      const { rows } = parsePastedList(`SKU\t${quantity}\nTEE-1\t3`);
      expect(rows).toEqual([{ sku: "TEE-1", quantity: "3" }]);
    }
    expect(parsePastedList("SHIRT\tmany\nTEE-2\t3").rows).toHaveLength(2);
    expect(parsePastedList("TEE-1\tmany\nTEE-2\t3").rows[0]).toEqual({
      sku: "TEE-1",
      quantity: "many",
    });
  });

  it("asks for one when a row has no quantity", () => {
    expect(parsePastedList("TEE-1\nTEE-2\t").rows).toEqual([
      { sku: "TEE-1", quantity: "1" },
      { sku: "TEE-2", quantity: "1" },
    ]);
  });

  it("keeps a quantity with thousands separators whole", () => {
    expect(parsePastedList("TEE-1,1,000\nTEE-2, 12,500").rows).toEqual([
      { sku: "TEE-1", quantity: "1,000" },
      { sku: "TEE-2", quantity: "12,500" },
    ]);
    expect(parsePastedList("TEE-1,3,Blue tee").rows[0].quantity).toBe("3");
  });

  it("keeps spaces inside an SKU", () => {
    expect(parsePastedList("TEE RED\t2").rows[0].sku).toBe("TEE RED");
  });

  it("says how many rows did not fit", () => {
    const list = parsePastedList("A1\t1\nA2\t1\nA3\t1", 2);
    expect(list.rows).toHaveLength(2);
    expect(list.dropped).toBe(1);
  });
});

describe("parseQuantity", () => {
  it.each(["0", "-1", "1.5", "1,000", "", "x", "1e3", "9999999"])(
    "refuses %j",
    (text) => expect(parseQuantity(text)).toBeNull(),
  );

  it("reads a whole number", () => expect(parseQuantity(" 24 ")).toBe(24));
});

describe("matchSku", () => {
  const candidate = (variantId: string, sku: string) =>
    ({ variantId, sku }) as VariantSuggestion;

  it("takes the exact SKU, whatever its case, over partial matches", () => {
    const match = matchSku(" tee-1 ", [
      candidate("variant_10", "TEE-10"),
      candidate("variant_1", "TEE-1"),
    ]);
    expect(match).toMatchObject({
      found: true,
      variant: { variantId: "variant_1" },
    });
  });

  it("finds nothing among partial matches alone", () => {
    expect(matchSku("TEE", [candidate("variant_1", "TEE-1")])).toEqual({
      found: false,
      reason: "unknown",
    });
  });

  it("does not choose between two sellers' products", () => {
    expect(
      matchSku("TEE-1", [
        candidate("variant_1", "TEE-1"),
        candidate("variant_2", "TEE-1"),
      ]),
    ).toEqual({ found: false, reason: "ambiguous" });
  });
});

describe("suggestVariants", () => {
  it("keeps the typed SKU when its product has more variants than fit", () => {
    const variants = ["TEE-S", "TEE-M", "TEE-XL-2", "TEE-XL"].map(
      (sku) => ({ sku }) as VariantSuggestion,
    );
    const skus = (query: string) =>
      suggestVariants(query, variants, 2).map(({ sku }) => sku);
    expect(skus(" tee-xl ")).toEqual(["TEE-XL", "TEE-XL-2"]);
    // A product's name matches no SKU, so Spree's order stays.
    expect(skus("shirt")).toEqual(["TEE-S", "TEE-M"]);
  });
});

describe("variantSuggestions", () => {
  it("lists every variant with an SKU, and no price where it is hidden", () => {
    const variant = {
      id: "variant_1",
      sku: "TEE-1",
      options_text: "Red",
      purchasable: true,
      minimum_order_quantity: 6,
      order_multiple: 3,
      price: { amount: null, currency: null },
    } as unknown as Variant;
    const product = {
      name: "Tee",
      variants: [variant, { ...variant, id: "variant_2", sku: null }],
    } as unknown as Product;

    expect(variantSuggestions([product], "en")).toEqual([
      {
        variantId: "variant_1",
        productName: "Tee",
        optionsText: "Red",
        sku: "TEE-1",
        displayPrice: undefined,
        purchasable: true,
        minimum_order_quantity: 6,
        order_multiple: 3,
      },
    ]);
  });
});
