import { type Cart, SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  carts: { get: vi.fn(), update: vi.fn(), items: { create: vi.fn() } },
  getOrCreateCart: vi.fn(),
  updateTag: vi.fn(),
  getCartQuantityRules: vi.fn(),
}));
const { carts, getOrCreateCart } = mocks;

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ carts: mocks.carts }),
  getCartOptions: async () => ({ spreeToken: "cart-token", token: "jwt" }),
}));
vi.mock("../cart", () => ({ getOrCreateCart: mocks.getOrCreateCart }));
vi.mock("../buying-company", () => ({ followCart: vi.fn() }));
vi.mock("../quantity-rules", () => ({
  getCartQuantityRules: mocks.getCartQuantityRules,
}));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));

import { addItemsToCart } from "../cart-items";

const OPTIONS = { spreeToken: "cart-token", token: "jwt" };
const cart = (fields: object = {}) =>
  ({ id: "cart_1", items: [], warnings: [], ...fields }) as unknown as Cart;
const refused = (status: number, code: string, message = "Refused") =>
  new SpreeError({ error: { code, message } }, status);
const sentItems = () =>
  carts.update.mock.calls.map(([, params]) =>
    params.items.map((item: { variant_id: string }) => item.variant_id),
  );

beforeEach(() => {
  vi.resetAllMocks();
  getOrCreateCart.mockResolvedValue(cart());
  mocks.getCartQuantityRules.mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("addItemsToCart", () => {
  it("sends every item in one request, one entry per variant", async () => {
    const updated = cart({ total_quantity: 6 });
    const quantityRules = { variant_1: { minimum: 5, multiple: 1 } };
    mocks.getCartQuantityRules.mockResolvedValue(quantityRules);
    carts.update.mockResolvedValue(updated);

    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 2 },
      { variantId: "variant_2", quantity: 1 },
      { variantId: "variant_1", quantity: 3 },
    ]);

    expect(carts.update).toHaveBeenCalledExactlyOnceWith(
      "cart_1",
      {
        items: [
          { variant_id: "variant_1", quantity: 5 },
          { variant_id: "variant_2", quantity: 1 },
        ],
      },
      OPTIONS,
    );
    expect(carts.get).not.toHaveBeenCalled();
    expect(result).toEqual({
      success: true,
      cart: updated,
      quantityRules,
      refused: [],
    });
    expect(mocks.getCartQuantityRules).toHaveBeenCalledWith(updated);
  });

  it("adds to what the cart holds, as the request sets quantities", async () => {
    const held = cart({
      items: [{ id: "li_1", variant_id: "variant_1", quantity: 4 }],
    });
    getOrCreateCart.mockResolvedValue(held);
    carts.get.mockResolvedValue(held);
    carts.update.mockResolvedValue(held);

    await addItemsToCart([{ variantId: "variant_1", quantity: 2 }]);

    expect(carts.update.mock.calls[0][1].items).toEqual([
      { variant_id: "variant_1", quantity: 6 },
    ]);
  });

  it("adds a variant on its own when its line holds a shopper's text", async () => {
    const held = cart({
      items: [
        {
          id: "li_1",
          variant_id: "variant_1",
          quantity: 4,
          custom_fields: [{ key: "custom.engraving", value: "Anna" }],
        },
      ],
    });
    getOrCreateCart.mockResolvedValue(held);
    carts.get.mockResolvedValue(held);
    carts.update.mockResolvedValue(held);
    carts.items.create.mockResolvedValue(held);

    await addItemsToCart([
      { variantId: "variant_1", quantity: 2 },
      { variantId: "variant_2", quantity: 1 },
    ]);

    expect(sentItems()).toEqual([["variant_2"]]);
    expect(carts.items.create).toHaveBeenCalledExactlyOnceWith(
      "cart_1",
      { variant_id: "variant_1", quantity: 2 },
      OPTIONS,
    );
  });

  it("reports the items Spree skipped, in its words", async () => {
    carts.update.mockResolvedValue(
      cart({
        warnings: [
          { code: "line_item_removed", message: "Something older" },
          {
            code: "quantity_rule_violated",
            message: "Order 6 or 12",
            item_index: 1,
          },
        ],
      }),
    );

    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 1 },
      { variantId: "variant_2", quantity: 7 },
    ]);

    expect(result).toMatchObject({
      refused: [
        {
          variantId: "variant_2",
          reason: "refused",
          message: "Order 6 or 12",
        },
      ],
    });
  });

  it("adds the others when the buyer may not order one of them", async () => {
    carts.update.mockImplementation(async (_id, { items }) => {
      if (
        items.some(
          (item: { variant_id: string }) => item.variant_id === "variant_3",
        )
      ) {
        throw refused(404, "variant_not_found");
      }
      return cart();
    });

    const result = await addItemsToCart(
      [1, 2, 3, 4].map((id) => ({ variantId: `variant_${id}`, quantity: 1 })),
    );

    expect(sentItems()).toEqual([
      ["variant_1", "variant_2", "variant_3", "variant_4"],
      ["variant_1", "variant_2"],
      ["variant_3", "variant_4"],
      ["variant_3"],
      ["variant_4"],
    ]);
    expect(result).toMatchObject({
      success: true,
      refused: [{ variantId: "variant_3", reason: "not_offered" }],
    });
  });

  it("sends once what the cart as a whole refuses", async () => {
    carts.update.mockRejectedValue(
      refused(422, "processing_error", "Checkout is under way"),
    );
    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 1 },
      { variantId: "variant_2", quantity: 1 },
    ]);
    const reason = { reason: "refused", message: "Checkout is under way" };
    expect(carts.update).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      refused: [
        { variantId: "variant_1", ...reason },
        { variantId: "variant_2", ...reason },
      ],
    });
  });

  it("says why a cart whose payment is under way can't change", async () => {
    carts.update.mockRejectedValue(
      refused(409, "completion_in_progress", "Checkout is under way"),
    );
    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 1 },
      { variantId: "variant_2", quantity: 1 },
    ]);
    const reason = { reason: "refused", message: "Checkout is under way" };
    expect(carts.update).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      refused: [
        { variantId: "variant_1", ...reason },
        { variantId: "variant_2", ...reason },
      ],
    });
  });

  it("finds the item whose required text is missing", async () => {
    carts.update.mockImplementation(async (_id, { items }) => {
      const index = items.findIndex(
        (item: { variant_id: string }) => item.variant_id === "variant_2",
      );
      if (index < 0) return cart();
      throw new SpreeError(
        {
          error: {
            code: "validation_error",
            message: "Engraving can't be blank",
            details: { [`items[${index}].custom_fields`]: ["can't be blank"] },
          },
        },
        422,
      );
    });
    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 1 },
      { variantId: "variant_2", quantity: 1 },
    ]);
    expect(result).toMatchObject({
      refused: [
        {
          variantId: "variant_2",
          reason: "refused",
          message: "Engraving can't be blank",
        },
      ],
    });
  });

  it("does not repeat Spree's advice to the merchant", async () => {
    carts.update.mockResolvedValue(
      cart({
        warnings: [
          {
            code: "only_active_products_can_be_added_to_cart",
            message: "Mark the product as active",
            item_index: 0,
          },
        ],
      }),
    );
    expect(
      await addItemsToCart([{ variantId: "variant_1", quantity: 1 }]),
    ).toMatchObject({
      refused: [{ variantId: "variant_1", reason: "not_offered" }],
    });
  });

  it("does not resend a request that failed for another reason", async () => {
    carts.update.mockRejectedValue(refused(503, "unavailable"));

    const result = await addItemsToCart([
      { variantId: "variant_1", quantity: 1 },
      { variantId: "variant_2", quantity: 1 },
    ]);

    expect(carts.update).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      refused: [
        { variantId: "variant_1", reason: "failed" },
        { variantId: "variant_2", reason: "failed" },
      ],
    });
  });

  it("leaves out quantities that aren't whole numbers above zero", async () => {
    await addItemsToCart([
      { variantId: "variant_1", quantity: 0 },
      { variantId: "variant_2", quantity: 1.5 },
    ]);
    expect(carts.update).not.toHaveBeenCalled();
  });

  it("fails as a whole when there is no cart to add to", async () => {
    getOrCreateCart.mockRejectedValue(new Error("Outage"));
    expect(
      await addItemsToCart([{ variantId: "variant_1", quantity: 1 }]),
    ).toEqual({ success: false, error: "Outage" });
  });
});
