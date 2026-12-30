import type { LineItem } from "@spree/sdk";
import { expect, it } from "vitest";
import { planReorder } from "@/lib/quick-order";

const line = (fields: object) =>
  ({
    variant_id: "variant_1",
    quantity: 3,
    name: "Tee",
    options_text: "Red",
    price: "9.00",
    gift_card: false,
    ...fields,
  }) as LineItem;

it("sends the variant and quantity, and never the old price", () => {
  expect(planReorder([line({ custom_fields: [] })])).toEqual({
    items: [{ variantId: "variant_1", quantity: 3, name: "Tee · Red" }],
    skipped: [],
  });
});

it("leaves out what can't be repeated as it was, and says why", () => {
  const { items, skipped } = planReorder([
    line({ name: "Gift", options_text: "", gift_card: true }),
    line({ name: "Ring", custom_fields: [{ key: "engraving" }] }),
    line({ name: "Old", variant_id: null }),
  ]);
  expect(items).toEqual([]);
  expect(skipped).toEqual([
    { name: "Gift", reason: "gift_card" },
    { name: "Ring · Red", reason: "personalized" },
    { name: "Old · Red", reason: "gone" },
  ]);
});
