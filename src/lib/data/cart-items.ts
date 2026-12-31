"use server";

import {
  type Cart,
  type LineItem,
  type RequestOptions,
  SpreeError,
} from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getCartOptions, getClient } from "@/lib/spree";
import { followCart } from "./buying-company";
import { getOrCreateCart } from "./cart";
import { getCartQuantityRules } from "./quantity-rules";
import { actionResult } from "./utils";

export interface CartItemInput {
  variantId: string;
  quantity: number;
}

export interface RefusedCartItem {
  variantId: string;
  /**
   * - `refused`: Spree won't sell this many; `message` says why, translated.
   * - `not_offered`: outside what the buyer may order.
   * - `failed`: the request failed, so it may or may not have been added.
   */
  reason: "refused" | "not_offered" | "failed";
  message?: string;
}

/**
 * Codes for a variant the buyer can't have in any quantity. Spree's own words
 * for them are none, or advice for the merchant.
 */
const NOT_OFFERED = [
  "variant_not_found",
  "only_active_products_can_be_added_to_cart",
];

/**
 * Codes for a cart Spree won't change right now, sent as a 409. No other 409
 * is a refusal: one about a repeated request leaves open whether it was done.
 */
const CART_LOCKED = ["completion_in_progress", "cart_already_updated"];

/** Whether Spree judged the request, rather than failed to answer it. */
function isRefusal(error: unknown): error is SpreeError {
  return (
    error instanceof SpreeError &&
    (NOT_OFFERED.includes(error.code) ||
      CART_LOCKED.includes(error.code) ||
      error.status === 422)
  );
}

/**
 * Whether the refusal is about one item of several. Any other, such as a cart
 * whose checkout is under way, holds for each of them.
 */
function isAboutOneItem({ code, details }: SpreeError): boolean {
  return (
    NOT_OFFERED.includes(code) ||
    Object.keys(details ?? {}).some((key) => key.startsWith("items["))
  );
}

function refusal(
  variantId: string,
  { code, message }: { code: string; message: string },
): RefusedCartItem {
  return NOT_OFFERED.includes(code)
    ? { variantId, reason: "not_offered" }
    : { variantId, reason: "refused", message };
}

/** The same variant twice is one item: Spree judges the sum. */
function mergeItems(items: CartItemInput[]): CartItemInput[] {
  const quantities = new Map<string, number>();
  for (const { variantId, quantity } of items) {
    if (!variantId || !Number.isInteger(quantity) || quantity < 1) continue;
    quantities.set(variantId, (quantities.get(variantId) ?? 0) + quantity);
  }
  return Array.from(quantities, ([variantId, quantity]) => ({
    variantId,
    quantity,
  }));
}

/**
 * Whether setting the variant's quantity could land on the wrong line: lines
 * of one variant are kept apart by what the shopper wrote on them and by who
 * a gift card is for.
 */
function needsOwnRequest(lines: LineItem[]): boolean {
  return (
    lines.length > 1 ||
    lines.some((line) => line.gift_card || !!line.custom_fields?.length)
  );
}

/**
 * Adds many items to the cart, on top of what it holds. An item
 * Spree refuses is reported and the others stay added.
 *
 * Spree takes the items in one request, which sets quantities, so what the
 * cart already holds is counted in. It refuses the whole request when the
 * buyer may not order one of the variants, without naming it. The items are
 * then sent in halves until the variant is found.
 */
export async function addItemsToCart(items: CartItemInput[]) {
  return actionResult(async () => {
    const answer = async (cart: Cart, refused: RefusedCartItem[]) => {
      await followCart(cart);
      return {
        cart,
        refused,
        quantityRules: await getCartQuantityRules(cart),
      };
    };
    const wanted = mergeItems(items);
    let cart: Cart = await getOrCreateCart();
    if (wanted.length === 0) return answer(cart, []);

    const client = getClient();
    const options: RequestOptions = await getCartOptions();
    const isHeld = ({ variantId }: CartItemInput) =>
      cart.items.some((line) => line.variant_id === variantId);
    if (wanted.some(isHeld)) {
      cart = await client.carts.get(
        cart.id,
        { expand: ["items.custom_fields"] },
        options,
      );
    }

    const cartId = cart.id;
    const heldLines = cart.items;
    const linesOf = (variantId: string) =>
      heldLines.filter((line) => line.variant_id === variantId);
    const refused: RefusedCartItem[] = [];

    /** Runs a request; when it fails for no item's fault, reports its items. */
    const attempt = async (
      group: CartItemInput[],
      request: () => Promise<Cart>,
      onRefusal: (error: SpreeError) => Promise<void> | void,
    ) => {
      try {
        cart = await request();
      } catch (error) {
        unstable_rethrow(error);
        if (isRefusal(error)) return onRefusal(error);
        console.error(error);
        refused.push(
          ...group.map(({ variantId }) => ({
            variantId,
            reason: "failed" as const,
          })),
        );
      }
    };

    const setTogether = async (group: CartItemInput[]): Promise<void> => {
      if (group.length === 0) return;
      await attempt(
        group,
        async () => {
          const updated = await client.carts.update(
            cartId,
            {
              items: group.map(({ variantId, quantity }) => ({
                variant_id: variantId,
                quantity: quantity + (linesOf(variantId)[0]?.quantity ?? 0),
              })),
            },
            options,
          );
          for (const warning of updated.warnings) {
            const item = group[warning.item_index ?? -1];
            if (item) refused.push(refusal(item.variantId, warning));
          }
          return updated;
        },
        async (error) => {
          if (group.length === 1 || !isAboutOneItem(error)) {
            refused.push(
              ...group.map(({ variantId }) => refusal(variantId, error)),
            );
            return;
          }
          const middle = Math.ceil(group.length / 2);
          await setTogether(group.slice(0, middle));
          await setTogether(group.slice(middle));
        },
      );
    };

    const alone = wanted.filter(({ variantId }) =>
      needsOwnRequest(linesOf(variantId)),
    );
    await setTogether(wanted.filter((item) => !alone.includes(item)));
    for (const item of alone) {
      await attempt(
        [item],
        () =>
          client.carts.items.create(
            cartId,
            { variant_id: item.variantId, quantity: item.quantity },
            options,
          ),
        (error) => {
          refused.push(refusal(item.variantId, error));
        },
      );
    }

    updateTag("cart");
    return answer(cart, refused);
  }, "Failed to add items to cart");
}
