import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cartTokensOf } from "../context";
import { CART_OPTIONS, testContext } from "../test/context";
import {
  addItem,
  applyCode,
  associateCart,
  createCart,
  getCart,
  getOrCreateCart,
  removeDiscountCode,
  removeGiftCard,
  removeItem,
  requireCartId,
  updateItem,
} from "./index";

const client = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    associate: vi.fn(),
    items: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    discountCodes: { apply: vi.fn(), remove: vi.fn() },
    giftCards: { apply: vi.fn(), remove: vi.fn() },
  },
  channel: { get: vi.fn() },
};

const cart = {
  id: "cart-1",
  number: "R123456",
  token: "order-token-123",
  channel_id: null,
  items: [],
};

function spreeError(code: string, message: string, status: number) {
  return new SpreeError({ error: { code, message } }, status);
}

describe("cart", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    client.channel.get.mockResolvedValue({ id: "ch-dtc", code: "public" });
  });

  describe("getCart", () => {
    it("reads the remembered cart with its credentials", async () => {
      client.carts.get.mockResolvedValue(cart);

      const result = await getCart(testContext(client));

      expect(client.carts.get).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: undefined,
      });
      expect(result).toEqual({ cart });
    });

    it("returns null without a cart or a customer, asking nothing", async () => {
      const result = await getCart(
        testContext(client, { cartId: undefined, spreeToken: undefined }),
      );

      expect(result).toEqual({ cart: null });
      expect(client.carts.get).not.toHaveBeenCalled();
    });

    it("forgets a remembered cart on another channel", async () => {
      client.carts.get.mockResolvedValue({ ...cart, channel_id: "ch-b2b" });

      const result = await getCart(testContext(client));

      expect(result).toEqual({ cart: null, tokens: { type: "clear" } });
    });

    it("keeps a remembered cart on the context's channel", async () => {
      client.carts.get.mockResolvedValue({ ...cart, channel_id: "ch-dtc" });

      const result = await getCart(testContext(client));

      expect(result.cart).toMatchObject({ id: "cart-1" });
      expect(result.tokens).toBeUndefined();
    });

    it("keeps the cart when the channel lookup fails", async () => {
      const context = testContext(client);
      client.carts.get.mockResolvedValue({ ...cart, channel_id: "ch-dtc" });
      client.channel.get.mockRejectedValue(new Error("timeout"));

      const result = await getCart(context);

      expect(result.cart).toMatchObject({ id: "cart-1" });
      expect(context.rethrow).toHaveBeenCalled();
    });

    it("forgets a remembered cart that is gone", async () => {
      const context = testContext(client);
      const gone = spreeError("record_not_found", "Not found", 404);
      client.carts.get.mockRejectedValue(gone);

      const result = await getCart(context);

      expect(result).toEqual({ cart: null, tokens: { type: "clear" } });
      expect(context.rethrow).toHaveBeenCalledWith(gone);
    });

    it("reads an explicit cart across channels and never forgets it", async () => {
      client.carts.get.mockResolvedValueOnce({
        ...cart,
        id: "cart-9",
        channel_id: "ch-b2b",
      });

      const found = await getCart(testContext(client), { cartId: "cart-9" });
      expect(found.cart).toMatchObject({ id: "cart-9" });
      expect(client.channel.get).not.toHaveBeenCalled();

      client.carts.get.mockRejectedValueOnce(new Error("gone"));
      const missing = await getCart(testContext(client), { cartId: "cart-9" });
      expect(missing).toEqual({ cart: null });
    });

    it("adopts a signed-in customer's latest cart when none is remembered", async () => {
      client.carts.list.mockResolvedValue({ data: [cart] });

      const result = await getCart(
        testContext(client, { cartId: undefined, token: "jwt" }),
      );

      expect(client.carts.list).toHaveBeenCalledWith({ token: "jwt" });
      expect(result).toEqual({
        cart,
        tokens: {
          type: "set",
          cartId: "cart-1",
          spreeToken: "order-token-123",
        },
      });
    });

    it("does not adopt a listed cart from another channel", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ ...cart, channel_id: "ch-b2b" }],
      });

      const result = await getCart(
        testContext(client, { cartId: undefined, token: "jwt" }),
      );

      expect(result).toEqual({ cart: null });
    });
  });

  describe("createCart", () => {
    it("creates a cart in the shopper's market and remembers it", async () => {
      client.carts.create.mockResolvedValue(cart);

      const result = await createCart(
        testContext(client, { locale: "de", country: "DE" }),
      );

      expect(client.carts.create).toHaveBeenCalledWith(undefined, {
        locale: "de",
        country: "DE",
      });
      expect(result.tokens).toEqual({
        type: "set",
        cartId: "cart-1",
        spreeToken: "order-token-123",
      });
    });

    it("creates a signed-in customer's cart as theirs, with its params", async () => {
      client.carts.create.mockResolvedValue(cart);

      await createCart(testContext(client, { token: "jwt" }), {
        currency: "EUR",
      });

      expect(client.carts.create).toHaveBeenCalledWith(
        { currency: "EUR" },
        { locale: "en", country: "US", token: "jwt" },
      );
    });
  });

  describe("getOrCreateCart", () => {
    it("returns the existing cart", async () => {
      client.carts.get.mockResolvedValue(cart);

      const result = await getOrCreateCart(testContext(client));

      expect(result).toEqual({ cart, tokens: undefined, created: false });
      expect(client.carts.create).not.toHaveBeenCalled();
    });

    it("creates one when the remembered cart is gone", async () => {
      client.carts.get.mockRejectedValue(new Error("gone"));
      client.carts.create.mockResolvedValue({ ...cart, id: "cart-2" });

      const result = await getOrCreateCart(testContext(client));

      expect(result.created).toBe(true);
      expect(result.tokens).toEqual({
        type: "set",
        cartId: "cart-2",
        spreeToken: "order-token-123",
      });
    });
  });

  describe("requireCartId", () => {
    it("returns the remembered cart", async () => {
      await expect(requireCartId(testContext(client))).resolves.toEqual({
        cartId: "cart-1",
      });
    });

    it("adopts a signed-in customer's latest cart", async () => {
      client.carts.list.mockResolvedValue({ data: [cart] });

      const result = await requireCartId(
        testContext(client, { cartId: undefined, token: "jwt" }),
      );

      expect(result).toEqual({
        cartId: "cart-1",
        tokens: {
          type: "set",
          cartId: "cart-1",
          spreeToken: "order-token-123",
        },
      });
    });

    it("throws when there is no cart", async () => {
      await expect(
        requireCartId(testContext(client, { cartId: undefined })),
      ).rejects.toThrow("No cart found");
    });
  });

  describe("addItem", () => {
    it("adds to the existing cart", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.items.create.mockResolvedValue(cart);

      const result = await addItem(testContext(client), "variant-1", 2);

      expect(client.carts.items.create).toHaveBeenCalledWith(
        "cart-1",
        { variant_id: "variant-1", quantity: 2 },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ cart, tokens: undefined });
    });

    it("adds to a new cart with that cart's token", async () => {
      client.carts.create.mockResolvedValue({
        ...cart,
        id: "cart-2",
        token: "new-token",
      });
      client.carts.items.create.mockResolvedValue(cart);

      const result = await addItem(
        testContext(client, { cartId: undefined, spreeToken: undefined }),
        "variant-1",
        1,
        { email: "friend@example.com" } as never,
      );

      expect(client.carts.items.create).toHaveBeenCalledWith(
        "cart-2",
        {
          variant_id: "variant-1",
          quantity: 1,
          recipient: { email: "friend@example.com" },
        },
        { spreeToken: "new-token", token: undefined },
      );
      expect(result.tokens).toEqual({
        type: "set",
        cartId: "cart-2",
        spreeToken: "new-token",
      });
    });

    it("lets the API's refusal through", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.items.create.mockRejectedValue(
        new Error("Variant not found"),
      );

      await expect(addItem(testContext(client), "bad", 1)).rejects.toThrow(
        "Variant not found",
      );
    });

    it("attaches a new cart's tokens to the API's refusal", async () => {
      client.carts.create.mockResolvedValue({
        ...cart,
        id: "cart-2",
        token: "new-token",
      });
      client.carts.items.create.mockRejectedValue(new Error("Out of stock"));

      const error = await addItem(
        testContext(client, { cartId: undefined, spreeToken: undefined }),
        "variant-1",
        1,
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe("Out of stock");
      expect(cartTokensOf(error)).toEqual({
        type: "set",
        cartId: "cart-2",
        spreeToken: "new-token",
      });
    });
  });

  describe("updateItem and removeItem", () => {
    it("sets a line item's quantity", async () => {
      client.carts.items.update.mockResolvedValue(cart);

      const result = await updateItem(testContext(client), "li-1", 3);

      expect(client.carts.items.update).toHaveBeenCalledWith(
        "cart-1",
        "li-1",
        { quantity: 3 },
        CART_OPTIONS,
      );
      expect(result).toEqual({ cart, tokens: undefined });
    });

    it("sends the buyer's IP address when there is one", async () => {
      client.carts.items.update.mockResolvedValue(cart);

      await updateItem(
        testContext(client, { buyerIp: "203.0.113.7" }),
        "li-1",
        1,
      );

      expect(client.carts.items.update).toHaveBeenCalledWith(
        "cart-1",
        "li-1",
        { quantity: 1 },
        { ...CART_OPTIONS, buyerIp: "203.0.113.7" },
      );
    });

    it("removes a line item", async () => {
      client.carts.items.delete.mockResolvedValue(cart);

      const result = await removeItem(testContext(client), "li-1");

      expect(client.carts.items.delete).toHaveBeenCalledWith(
        "cart-1",
        "li-1",
        CART_OPTIONS,
      );
      expect(result.cart).toBe(cart);
    });

    it("writes to an adopted cart with that cart's token", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ ...cart, id: "cart-7", token: "adopted-token" }],
      });
      client.carts.items.update.mockResolvedValue(cart);

      await updateItem(
        testContext(client, {
          cartId: undefined,
          spreeToken: "stale-token",
          token: "jwt",
        }),
        "li-1",
        2,
      );

      expect(client.carts.items.update).toHaveBeenCalledWith(
        "cart-7",
        "li-1",
        { quantity: 2 },
        { spreeToken: "adopted-token", token: "jwt", locale: "en" },
      );
    });
  });

  describe("a failed write to an adopted cart", () => {
    it("carries the adopted cart's tokens on the error", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ ...cart, id: "cart-7", token: "adopted-token" }],
      });
      client.carts.items.update.mockRejectedValue(new Error("Out of stock"));

      const error = await updateItem(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "li-1",
        99,
      ).catch((caught: unknown) => caught);

      expect(error).toEqual(new Error("Out of stock"));
      expect(cartTokensOf(error)).toEqual({
        type: "set",
        cartId: "cart-7",
        spreeToken: "adopted-token",
      });
    });
  });

  describe("associateCart", () => {
    it("does nothing for a guest", async () => {
      await expect(associateCart(testContext(client))).resolves.toEqual({
        attempted: false,
      });
      expect(client.carts.associate).not.toHaveBeenCalled();
    });

    it("attaches the cart to the customer", async () => {
      client.carts.associate.mockResolvedValue(cart);

      const result = await associateCart(testContext(client, { token: "jwt" }));

      expect(client.carts.associate).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: "jwt",
      });
      expect(result).toEqual({ attempted: true });
    });

    it("forgets a cart the API will not attach", async () => {
      client.carts.associate.mockRejectedValue(new Error("Forbidden"));

      const result = await associateCart(testContext(client, { token: "jwt" }));

      expect(result).toEqual({ attempted: true, tokens: { type: "clear" } });
    });
  });

  describe("applyCode", () => {
    it("applies a discount code", async () => {
      client.carts.discountCodes.apply.mockResolvedValue(cart);

      const result = await applyCode(testContext(client), "SAVE10");

      expect(client.carts.discountCodes.apply).toHaveBeenCalledWith(
        "cart-1",
        "SAVE10",
        CART_OPTIONS,
      );
      expect(result).toEqual({
        success: true,
        cart,
        type: "discount",
        tokens: undefined,
      });
      expect(client.carts.giftCards.apply).not.toHaveBeenCalled();
    });

    it("applies the code to the cart a checkout names, not the remembered one", async () => {
      client.carts.discountCodes.apply.mockResolvedValue(cart);

      await applyCode(
        testContext(client, { cartId: "cart-remembered" }),
        "SAVE10",
        { cartId: "cart-1" },
      );

      expect(client.carts.list).not.toHaveBeenCalled();
      expect(client.carts.discountCodes.apply).toHaveBeenCalledWith(
        "cart-1",
        "SAVE10",
        CART_OPTIONS,
      );
    });

    it("falls back to a gift card when the discount code is unknown", async () => {
      client.carts.discountCodes.apply.mockRejectedValue(
        spreeError("processing_error", "Coupon not found", 422),
      );
      client.carts.giftCards.apply.mockResolvedValue(cart);

      const result = await applyCode(testContext(client), "GC-ABCD-1234");

      expect(result).toMatchObject({ success: true, type: "gift_card" });
    });

    it("falls back on a 404 too", async () => {
      client.carts.discountCodes.apply.mockRejectedValue(
        spreeError("record_not_found", "Not found", 404),
      );
      client.carts.giftCards.apply.mockResolvedValue(cart);

      const result = await applyCode(testContext(client), "GC-1");

      expect(result).toMatchObject({ success: true, type: "gift_card" });
    });

    it("reports the discount code's message when both are unknown", async () => {
      client.carts.discountCodes.apply.mockRejectedValue(
        spreeError("processing_error", "Coupon not found", 422),
      );
      client.carts.giftCards.apply.mockRejectedValue(
        spreeError("gift_card_not_found", "Gift card not found", 404),
      );

      const result = await applyCode(testContext(client), "INVALID");

      expect(result).toEqual({
        success: false,
        error: "Coupon not found",
        tokens: undefined,
      });
    });

    it("reports the gift card's own refusal", async () => {
      client.carts.discountCodes.apply.mockRejectedValue(
        spreeError("processing_error", "Coupon not found", 422),
      );
      client.carts.giftCards.apply.mockRejectedValue(
        spreeError("gift_card_expired", "The Gift Card has expired.", 422),
      );

      const result = await applyCode(testContext(client), "EXPIRED-GC");

      expect(result).toMatchObject({
        success: false,
        error: "The Gift Card has expired.",
      });
    });

    it("does not try a gift card after a network error or a 500", async () => {
      client.carts.discountCodes.apply.mockRejectedValueOnce(
        new Error("Network error"),
      );
      expect(await applyCode(testContext(client), "SAVE10")).toMatchObject({
        success: false,
        error: "Network error",
      });

      client.carts.discountCodes.apply.mockRejectedValueOnce(
        spreeError("internal_error", "Internal server error", 500),
      );
      expect(await applyCode(testContext(client), "SAVE10")).toMatchObject({
        success: false,
        error: "Internal server error",
      });
      expect(client.carts.giftCards.apply).not.toHaveBeenCalled();
    });

    it("falls back to a generic message for a non-Error", async () => {
      client.carts.discountCodes.apply.mockRejectedValue("boom");

      const result = await applyCode(testContext(client), "SAVE10");

      expect(result).toMatchObject({
        success: false,
        error: "The entered code is not valid",
      });
    });

    it("throws when there is no cart", async () => {
      await expect(
        applyCode(testContext(client, { cartId: undefined }), "SAVE10"),
      ).rejects.toThrow("No cart found");
    });
  });

  describe("removeDiscountCode and removeGiftCard", () => {
    it("removes a discount code", async () => {
      client.carts.discountCodes.remove.mockResolvedValue(cart);

      const result = await removeDiscountCode(testContext(client), "SAVE10");

      expect(client.carts.discountCodes.remove).toHaveBeenCalledWith(
        "cart-1",
        "SAVE10",
        CART_OPTIONS,
      );
      expect(result.cart).toBe(cart);
    });

    it("removes a gift card", async () => {
      client.carts.giftCards.remove.mockResolvedValue(cart);

      const result = await removeGiftCard(testContext(client), "gc_abc123");

      expect(client.carts.giftCards.remove).toHaveBeenCalledWith(
        "cart-1",
        "gc_abc123",
        CART_OPTIONS,
      );
      expect(result.cart).toBe(cart);
    });

    it("lets the API's refusal through", async () => {
      client.carts.giftCards.remove.mockRejectedValue(
        new Error("Gift card not found"),
      );

      await expect(
        removeGiftCard(testContext(client), "gc_abc123"),
      ).rejects.toThrow("Gift card not found");
    });
  });
});
