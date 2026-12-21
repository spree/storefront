import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CART_OPTIONS, testContext } from "../test/context";
import {
  completeOrder,
  getCheckoutCart,
  getCompletedOrder,
  getOrderFields,
  selectDeliveryRate,
  updateAddresses,
  updateMarket,
  updateOrderFields,
  updatePoNumber,
} from "./api";

const client = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    complete: vi.fn(),
    fulfillments: { update: vi.fn() },
  },
  channel: { get: vi.fn() },
  customFieldDefinitions: { list: vi.fn() },
  orders: { get: vi.fn() },
  request: vi.fn(),
};

const cart = {
  id: "cart-1",
  number: "R100",
  current_step: "address",
  channel_id: "ch-dtc",
};

// A Spree 6 order has completed_at but no checkout step.
const placedOrder = {
  id: "or_1",
  cart_id: "cart-1",
  number: "R100",
  completed_at: "2026-11-24T12:00:00.000Z",
};

const orderGroup = {
  id: "og_1",
  number: "R100",
  orders: [
    { id: "or_1", number: "R100-1" },
    { id: "or_2", number: "R100-2" },
  ],
};

function spreeError(status: number, message = "Refused", details?: object) {
  const error = new SpreeError(
    { error: { code: "error", message } } as ConstructorParameters<
      typeof SpreeError
    >[0],
    status,
  );
  if (details) Object.assign(error, { details });
  return error;
}

describe("checkout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    client.channel.get.mockResolvedValue({ id: "ch-dtc" });
  });

  describe("getCheckoutCart", () => {
    it("returns the current cart when it is the checkout's", async () => {
      client.carts.get.mockResolvedValue(cart);

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result).toEqual({ cart });
      expect(client.orders.get).not.toHaveBeenCalled();
    });

    it("marks the order a completed cart became as complete", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));
      client.orders.get.mockResolvedValue(placedOrder);

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(client.orders.get).toHaveBeenCalledWith(
        "cart-1",
        undefined,
        CART_OPTIONS,
      );
      expect(result.cart).toEqual({ ...placedOrder, current_step: "complete" });
      // The remembered cart is gone, so it is forgotten.
      expect(result.tokens).toEqual({ type: "clear" });
    });

    it("marks a split checkout's order group as complete", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));
      client.orders.get.mockResolvedValue(orderGroup);

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result.cart).toEqual({ ...orderGroup, current_step: "complete" });
    });

    it("reads the checkout's cart by id, not the one the context remembers", async () => {
      client.carts.get.mockResolvedValue(cart);

      const result = await getCheckoutCart(
        testContext(client, { cartId: "cart-remembered", token: "jwt" }),
        "cart-1",
      );

      expect(client.carts.list).not.toHaveBeenCalled();
      expect(client.carts.get).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: "jwt",
      });
      expect(result).toEqual({ cart });
    });

    it("keeps the remembered cart when another checkout's cart is gone", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));
      client.orders.get.mockResolvedValue(placedOrder);

      const result = await getCheckoutCart(
        testContext(client, { cartId: "cart-remembered" }),
        "cart-1",
      );

      expect(result.tokens).toBeUndefined();
    });

    it("doesn't open another surface's cart", async () => {
      client.channel.get.mockResolvedValue({ id: "ch-dtc" });
      client.carts.get.mockResolvedValue({ ...cart, channel_id: "ch-b2b" });
      client.orders.get.mockRejectedValue(new Error("Not found"));

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result.cart).toBeNull();
    });

    it("doesn't open a cart whose channel can't be confirmed", async () => {
      client.channel.get.mockRejectedValue(new Error("Timeout"));
      client.carts.get.mockResolvedValue({ ...cart, channel_id: "ch-b2b" });
      client.orders.get.mockRejectedValue(new Error("Not found"));

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result.cart).toBeNull();
    });

    it("doesn't open a cart that names no channel", async () => {
      client.carts.get.mockResolvedValue({ ...cart, channel_id: null });
      client.orders.get.mockRejectedValue(new Error("Not found"));

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result.cart).toBeNull();
    });

    it("remembers the cart for a signed-in shopper with none remembered", async () => {
      const opened = { ...cart, token: "t1" };
      client.carts.get.mockResolvedValue(opened);

      const result = await getCheckoutCart(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "cart-1",
      );

      expect(result).toEqual({
        cart: opened,
        tokens: { type: "set", cartId: "cart-1", spreeToken: "t1" },
      });
    });

    it("forgets nothing when neither the cart nor an order can be read", async () => {
      client.carts.get.mockRejectedValue(new Error("Timeout"));
      client.orders.get.mockRejectedValue(new Error("Timeout"));

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result).toEqual({ cart: null });
    });

    it("answers with the placed order when a newer cart is open", async () => {
      client.carts.get.mockResolvedValue({ ...cart, id: "cart_new" });
      client.orders.get.mockResolvedValue(placedOrder);

      const result = await getCheckoutCart(testContext(client), "cart-1");

      expect(result.cart).toEqual({ ...placedOrder, current_step: "complete" });
    });

    it("returns null when both the cart and the order fail", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));
      client.orders.get.mockRejectedValue(new Error("Not found"));

      const result = await getCheckoutCart(testContext(client), "bad-id");

      expect(result.cart).toBeNull();
    });
  });

  describe("getCompletedOrder", () => {
    it("returns the order the cart id names", async () => {
      client.orders.get.mockResolvedValue(orderGroup);

      await expect(
        getCompletedOrder(testContext(client), "cart-1"),
      ).resolves.toBe(orderGroup);
      expect(client.carts.complete).not.toHaveBeenCalled();
    });

    it("replays completion only once the cart is gone", async () => {
      client.orders.get.mockRejectedValue(spreeError(404));
      client.carts.get.mockRejectedValue(spreeError(404));
      client.carts.complete.mockResolvedValue(orderGroup);

      const result = await getCompletedOrder(testContext(client), "cart-1");

      expect(client.carts.complete).toHaveBeenCalledWith(
        "cart-1",
        CART_OPTIONS,
      );
      expect(result).toBe(orderGroup);
    });

    it("never places a cart that is still open", async () => {
      client.orders.get.mockRejectedValue(spreeError(404));
      client.carts.get.mockResolvedValue(cart);

      await expect(
        getCompletedOrder(testContext(client), "cart-1"),
      ).resolves.toBeNull();
      expect(client.carts.complete).not.toHaveBeenCalled();
    });

    it("does not replay when the cart lookup fails for another reason", async () => {
      client.orders.get.mockRejectedValue(spreeError(404));
      client.carts.get.mockRejectedValue(spreeError(500));

      await expect(
        getCompletedOrder(testContext(client), "cart-1"),
      ).resolves.toBeNull();
      expect(client.carts.complete).not.toHaveBeenCalled();
    });
  });

  describe("cart writes", () => {
    it("writes the email and addresses", async () => {
      client.carts.update.mockResolvedValue(cart);
      const addresses = { email: "test@example.com", use_shipping: true };

      const result = await updateAddresses(
        testContext(client),
        "cart-1",
        addresses,
      );

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        addresses,
        CART_OPTIONS,
      );
      expect(result).toEqual({ cart });
    });

    it("lets the API's refusal through", async () => {
      client.carts.update.mockRejectedValue(new Error("Invalid address"));

      await expect(
        updateAddresses(testContext(client), "cart-1", {}),
      ).rejects.toThrow("Invalid address");
    });

    it("writes the trimmed purchase order number", async () => {
      client.carts.update.mockResolvedValue(cart);

      await updatePoNumber(testContext(client), "cart-1", "  PO-2026-0418 ");

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { po_number: "PO-2026-0418" },
        CART_OPTIONS,
      );
    });

    it("clears the purchase order number when it is emptied", async () => {
      client.carts.update.mockResolvedValue(cart);

      await updatePoNumber(testContext(client), "cart-1", "   ");

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { po_number: null },
        CART_OPTIONS,
      );
    });

    it("moves the cart to another market", async () => {
      client.carts.update.mockResolvedValue(cart);

      await updateMarket(testContext(client), "cart-1", {
        currency: "EUR",
        locale: "de",
      });

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { currency: "EUR", locale: "de" },
        CART_OPTIONS,
      );
    });

    it("chooses a delivery rate", async () => {
      client.carts.fulfillments.update.mockResolvedValue(cart);

      await selectDeliveryRate(
        testContext(client),
        "cart-1",
        "ship-1",
        "rate-1",
      );

      expect(client.carts.fulfillments.update).toHaveBeenCalledWith(
        "cart-1",
        "ship-1",
        { selected_delivery_rate_id: "rate-1" },
        CART_OPTIONS,
      );
    });

    it("remembers the written cart for a signed-in shopper with none remembered", async () => {
      client.carts.update.mockResolvedValue({ ...cart, token: "t1" });

      const result = await updateAddresses(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "cart-1",
        { email: "a@b.c" },
      );

      expect(result.tokens).toEqual({
        type: "set",
        cartId: "cart-1",
        spreeToken: "t1",
      });
    });

    it("writes to the cart the page shows, not the remembered one", async () => {
      client.carts.update.mockResolvedValue(cart);

      await updateAddresses(
        testContext(client, { cartId: "cart-remembered" }),
        "cart-1",
        { email: "a@b.c" },
      );

      expect(client.carts.list).not.toHaveBeenCalled();
      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { email: "a@b.c" },
        CART_OPTIONS,
      );
    });
  });

  describe("getOrderFields", () => {
    const giftMessage = {
      id: "cfdef_1",
      full_key: "checkout.gift_message",
      label: "Gift message",
      field_type: "short_text",
      validations: { required: true, multiple: false, choices: [] },
    };
    const listDefinitions = client.customFieldDefinitions.list;

    it("lists the order fields shoppers fill in, with the cart's values", async () => {
      listDefinitions.mockResolvedValue({
        data: [
          giftMessage,
          { ...giftMessage, id: "cfdef_2", field_type: "json" },
        ],
      });
      client.request.mockResolvedValue({
        custom_fields: [{ key: "checkout.gift_message", value: "Love you" }],
      });

      const result = await getOrderFields(
        testContext(client, { cartId: "cart-remembered" }),
        "cart-1",
      );

      expect(listDefinitions).toHaveBeenCalledWith(
        { resource_type_eq: "order", limit: 100, page: 1 },
        { locale: "en", country: "US" },
      );
      expect(client.request).toHaveBeenCalledWith("GET", "/carts/cart-1", {
        ...CART_OPTIONS,
        params: { expand: "custom_fields" },
      });
      expect(result).toEqual({
        definitions: [giftMessage],
        values: { "checkout.gift_message": "Love you" },
        failed: false,
      });
    });

    it("reads every page of order fields", async () => {
      const deliveryNote = {
        ...giftMessage,
        id: "cfdef_3",
        full_key: "checkout.delivery_note",
      };
      listDefinitions.mockImplementation((params: { page: number }) =>
        Promise.resolve({
          data: params.page === 2 ? [deliveryNote] : [giftMessage],
          meta: { pages: 2 },
        }),
      );
      client.request.mockResolvedValue({ custom_fields: [] });

      const result = await getOrderFields(testContext(client), "cart-1");

      expect(result.definitions).toEqual([giftMessage, deliveryNote]);
    });

    it("reads no cart for a store that asks for nothing", async () => {
      listDefinitions.mockResolvedValue({ data: [] });

      const result = await getOrderFields(testContext(client), "cart-1");

      expect(client.request).not.toHaveBeenCalled();
      expect(result).toEqual({ definitions: [], values: {}, failed: false });
    });

    it("reports a failed read instead of asking for nothing", async () => {
      const context = testContext(client);
      listDefinitions.mockRejectedValue(new Error("Server error"));

      await expect(getOrderFields(context, "cart-1")).resolves.toMatchObject({
        definitions: [],
        values: {},
        failed: true,
      });
      expect(context.rethrow).toHaveBeenCalled();
    });

    it("reports a failed later page instead of the fields read before it", async () => {
      listDefinitions.mockImplementation((params: { page: number }) =>
        params.page === 2
          ? Promise.reject(new Error("Server error"))
          : Promise.resolve({ data: [giftMessage], meta: { pages: 2 } }),
      );

      await expect(
        getOrderFields(testContext(client), "cart-1"),
      ).resolves.toMatchObject({
        definitions: [],
        failed: true,
      });
    });

    it("reports failed saved values instead of showing the fields blank", async () => {
      listDefinitions.mockResolvedValue({ data: [giftMessage] });
      client.request.mockRejectedValue(new Error("Server error"));

      await expect(
        getOrderFields(testContext(client), "cart-1"),
      ).resolves.toMatchObject({
        failed: true,
      });
    });
  });

  describe("updateOrderFields", () => {
    it("writes the values to the cart", async () => {
      client.carts.update.mockResolvedValue(cart);
      const entries = [{ key: "checkout.gift_message", value: "Love you" }];

      const result = await updateOrderFields(
        testContext(client),
        "cart-1",
        entries,
      );

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { custom_fields: entries },
        CART_OPTIONS,
      );
      expect(result).toEqual({ success: true, cart });
    });

    it("names each refused field by its key", async () => {
      client.carts.update.mockRejectedValue(
        spreeError(422, "Validation failed", {
          "custom_fields.checkout.gift_message": [
            { code: "too_long", message: "Gift message is too long" },
          ],
          email: ["is invalid"],
        }),
      );

      const result = await updateOrderFields(testContext(client), "cart-1", [
        { key: "checkout.gift_message", value: "x".repeat(300) },
      ]);

      expect(result).toEqual({
        success: false,
        error: "Validation failed",
        fieldErrors: { "checkout.gift_message": ["Gift message is too long"] },
        fieldsChanged: false,
      });
    });

    it("names a field refused by its place in the request, and says the fields changed", async () => {
      client.carts.update.mockRejectedValue(
        spreeError(422, "Validation failed", {
          "custom_fields[1].key": ["This field can't be filled in"],
        }),
      );

      const result = await updateOrderFields(testContext(client), "cart-1", [
        { key: "checkout.gift_message", value: "Love you" },
        { key: "checkout.retired_note", value: "Hi" },
      ]);

      expect(result).toMatchObject({
        success: false,
        fieldErrors: {
          "checkout.retired_note": ["This field can't be filled in"],
        },
        fieldsChanged: true,
      });
    });

    it("saves to the cart the fields were read from, not the remembered one", async () => {
      client.carts.update.mockResolvedValue(cart);
      const entries = [{ key: "checkout.gift_message", value: "Love you" }];

      await updateOrderFields(
        testContext(client, { cartId: "cart-remembered" }),
        "cart-1",
        entries,
      );

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        { custom_fields: entries },
        CART_OPTIONS,
      );
    });
  });

  describe("completeOrder", () => {
    beforeEach(() => {
      client.orders.get.mockRejectedValue(spreeError(404));
      client.carts.get.mockRejectedValue(new Error("Not found"));
    });

    it("places the order", async () => {
      client.carts.complete.mockResolvedValue(placedOrder);

      const result = await completeOrder(testContext(client), "cart-1");

      expect(client.carts.complete).toHaveBeenCalledWith(
        "cart-1",
        CART_OPTIONS,
      );
      expect(result).toEqual({
        success: true,
        order: placedOrder,
        staleCart: true,
      });
    });

    it("returns the order group of a checkout split by seller", async () => {
      client.carts.complete.mockResolvedValue(orderGroup);

      const result = await completeOrder(testContext(client), "cart-1");

      expect(result).toMatchObject({ success: true, order: orderGroup });
    });

    it("counts a 403 as success: the order was placed already", async () => {
      client.carts.complete.mockRejectedValue(
        Object.assign(new Error("Not authorized"), { status: 403 }),
      );

      const result = await completeOrder(testContext(client), "cart-1");

      expect(result).toEqual({ success: true, order: null, staleCart: true });
    });

    it("counts a 422 as success when a concurrent request placed the order", async () => {
      client.carts.complete.mockRejectedValue(
        Object.assign(new Error("Unprocessable Content"), { status: 422 }),
      );
      client.orders.get.mockResolvedValue(placedOrder);

      const result = await completeOrder(testContext(client), "cart-1");

      expect(result).toEqual({
        success: true,
        order: placedOrder,
        staleCart: true,
      });
    });

    it("reports the refusal when a 422 left no order behind", async () => {
      client.carts.complete.mockRejectedValue(
        Object.assign(
          new Error("Regional Mug cannot be delivered to the selected address"),
          { status: 422 },
        ),
      );

      const result = await completeOrder(testContext(client), "cart-1");

      expect(result).toEqual({
        success: false,
        error: "Regional Mug cannot be delivered to the selected address",
        staleCart: true,
      });
    });

    it("reports any other failure and leaves the cart as it is", async () => {
      client.carts.complete.mockRejectedValueOnce(
        new Error("Payment required"),
      );
      expect(await completeOrder(testContext(client), "cart-1")).toEqual({
        success: false,
        error: "Payment required",
        staleCart: false,
      });

      client.carts.complete.mockRejectedValueOnce("unexpected");
      expect(await completeOrder(testContext(client), "cart-1")).toEqual({
        success: false,
        error: "Failed to complete order",
        staleCart: false,
      });
    });
  });
});
