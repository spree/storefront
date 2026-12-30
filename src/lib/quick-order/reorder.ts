import type { LineItem } from "@spree/sdk";

/** An order's item as "Order again" sends it: never with its old price. */
export interface ReorderItem {
  variantId: string;
  quantity: number;
  name: string;
}

export interface SkippedReorderItem {
  name: string;
  /**
   * - `gift_card`: it needs a recipient, chosen on its page.
   * - `personalized`: it carries what the shopper wrote on it.
   * - `gone`: the order no longer knows which variant it was.
   */
  reason: "gift_card" | "personalized" | "gone";
}

type OrderedItem = Pick<
  LineItem,
  "variant_id" | "quantity" | "name" | "options_text"
> &
  Partial<Pick<LineItem, "gift_card" | "custom_fields">>;

function skipReason(item: OrderedItem): SkippedReorderItem["reason"] | null {
  if (!item.variant_id) return "gone";
  if (item.gift_card) return "gift_card";
  if (item.custom_fields?.length) return "personalized";
  return null;
}

/**
 * Which items of an order can go in a cart as they are. Whether Spree still
 * sells them to this buyer is for Spree to say when they are added.
 */
export function planReorder(items: OrderedItem[]): {
  items: ReorderItem[];
  skipped: SkippedReorderItem[];
} {
  const wanted: ReorderItem[] = [];
  const skipped: SkippedReorderItem[] = [];
  for (const item of items) {
    const name = [item.name, item.options_text].filter(Boolean).join(" · ");
    const reason = skipReason(item);
    if (reason) skipped.push({ name, reason });
    else {
      wanted.push({
        variantId: item.variant_id,
        quantity: item.quantity,
        name,
      });
    }
  }
  return { items: wanted, skipped };
}
