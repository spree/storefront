import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    complete: vi.fn(),
    fulfillments: { update: vi.fn() },
    discountCodes: { apply: vi.fn(), remove: vi.fn() },
    giftCards: { apply: vi.fn(), remove: vi.fn() },
  },
  customFieldDefinitions: { list: vi.fn() },
  orders: { get: vi.fn() },
  request: vi.fn(),
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getClientForSurface: () => mockClient,
  cacheTagSuffix: () => "",
  DEFAULT_SURFACE: "dtc",
  SURFACES: ["dtc", "wholesale"],
  isWholesaleEnabled: vi.fn().mockReturnValue(false),
  getCartToken: vi.fn().mockResolvedValue("order-token-123"),
  // DTC cart only; the wholesale cart cookie is absent so poison/surface
  // checks resolve to DTC.
  getCartId: vi.fn((surface = "dtc") =>
    Promise.resolve(surface === "wholesale" ? undefined : "order-1"),
  ),
  getAccessToken: vi.fn().mockResolvedValue(undefined),
  setCartCookies: vi.fn(),
  clearCartCookies: vi.fn(),
  // No wholesale cookie in these DTC tests → never poisoned.
  isPoisonedDtcCartId: vi.fn().mockResolvedValue(false),
  getCartOptions: vi.fn().mockResolvedValue({
    spreeToken: "order-token-123",
    token: undefined,
  }),
  requireCartId: vi.fn().mockResolvedValue("order-1"),
  getLocaleOptions: vi.fn().mockResolvedValue({ locale: "en", country: "US" }),
  withAuthRefresh: vi.fn(
    async (fn: (options: { token: string }) => Promise<unknown>) => {
      return fn({ token: "jwt-token" });
    },
  ),
}));

vi.mock("@spree/sdk", () => ({
  SpreeError: class SpreeError extends Error {
    code: string;
    status: number;
    constructor(
      response: { error: { code: string; message: string } },
      status: number,
    ) {
      super(response.error.message);
      this.code = response.error.code;
      this.status = status;
    }
  },
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

import { SpreeError } from "@spree/sdk";
import {
  applyCode,
  getCheckoutOrder,
  getCheckoutOrderFields,
  removeDiscountCode,
  removeGiftCard,
  selectDeliveryRate,
  updateCartCustomFields,
  updateCartMarket,
  updateCartPoNumber,
  updateOrderAddresses,
  updateOtherCartsMarket,
} from "@/lib/data/checkout";

const mockOrder = {
  id: "order-1",
  number: "R100",
  current_step: "address",
};

describe("checkout server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCheckoutOrder", () => {
    it("returns cart when still in checkout", async () => {
      mockClient.carts.get.mockResolvedValue(mockOrder);

      const result = await getCheckoutOrder("order-1");

      expect(mockClient.carts.get).toHaveBeenCalled();
      expect(result).toBe(mockOrder);
    });

    // A Spree 6 order has completed_at but no checkout step.
    const placedOrder = {
      id: "or_1",
      cart_id: "order-1",
      number: "R100",
      completed_at: "2026-11-24T12:00:00.000Z",
    };

    it("marks the order a completed cart became as complete", async () => {
      mockClient.carts.get.mockRejectedValue(new Error("Not found"));
      mockClient.orders.get.mockResolvedValue(placedOrder);

      const result = await getCheckoutOrder("order-1");

      expect(mockClient.orders.get).toHaveBeenCalledWith(
        "order-1",
        undefined,
        expect.anything(),
      );
      expect(result).toEqual({ ...placedOrder, current_step: "complete" });
    });

    it("marks a split checkout's order group as complete", async () => {
      const orderGroup = {
        id: "ogrp_1",
        number: "R100",
        orders: [placedOrder, { ...placedOrder, id: "or_2", number: "R101" }],
      };
      mockClient.carts.get.mockRejectedValue(new Error("Not found"));
      mockClient.orders.get.mockResolvedValue(orderGroup);

      const result = await getCheckoutOrder("order-1");

      expect(result).toEqual({ ...orderGroup, current_step: "complete" });
    });

    it("answers with the placed order when a newer cart is open", async () => {
      mockClient.carts.get.mockResolvedValue({ ...mockOrder, id: "cart_new" });
      mockClient.orders.get.mockResolvedValue(placedOrder);

      const result = await getCheckoutOrder("order-1");

      expect(result).toEqual({ ...placedOrder, current_step: "complete" });
    });

    it("returns null when both cart and order fail", async () => {
      mockClient.carts.get.mockRejectedValue(new Error("Not found"));
      mockClient.orders.get.mockRejectedValue(new Error("Not found"));

      const result = await getCheckoutOrder("bad-id");

      expect(result).toBeNull();
    });
  });

  describe("updateOrderAddresses", () => {
    it("returns success with order", async () => {
      mockClient.carts.update.mockResolvedValue(mockOrder);
      const addresses = { email: "test@example.com" };

      const result = await updateOrderAddresses("order-1", addresses);

      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-1",
        addresses,
        {
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, cart: mockOrder });
    });

    it("returns error on failure", async () => {
      mockClient.carts.update.mockRejectedValue(new Error("Invalid address"));

      const result = await updateOrderAddresses("order-1", {});

      expect(result).toEqual({
        success: false,
        error: "Invalid address",
      });
    });

    it("returns fallback message for non-Error throws", async () => {
      mockClient.carts.update.mockRejectedValue("unexpected");

      const result = await updateOrderAddresses("order-1", {});

      expect(result).toEqual({
        success: false,
        error: "Failed to update addresses",
      });
    });
  });

  describe("updateCartPoNumber", () => {
    it("writes the trimmed reference to the cart", async () => {
      const updatedOrder = { ...mockOrder, po_number: "PO-2026-0418" };
      mockClient.carts.update.mockResolvedValue(updatedOrder);

      const result = await updateCartPoNumber("order-1", "  PO-2026-0418 ");

      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-1",
        { po_number: "PO-2026-0418" },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, cart: updatedOrder });
    });

    it("clears the reference when the field is emptied", async () => {
      mockClient.carts.update.mockResolvedValue(mockOrder);

      await updateCartPoNumber("order-1", "   ");

      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-1",
        { po_number: null },
        { spreeToken: "order-token-123", token: undefined },
      );
    });

    it("returns error on failure", async () => {
      mockClient.carts.update.mockRejectedValue("unexpected");

      const result = await updateCartPoNumber("order-1", "PO-1");

      expect(result).toEqual({
        success: false,
        error: "Failed to save the purchase order number",
      });
    });
  });

  describe("getCheckoutOrderFields", () => {
    const giftMessage = {
      id: "cfdef_1",
      full_key: "checkout.gift_message",
      label: "Gift message",
      field_type: "short_text",
      validations: { required: true, multiple: false, choices: [] },
    };
    const listDefinitions = mockClient.customFieldDefinitions.list;

    it("lists the order fields shoppers fill in, with the cart's values", async () => {
      listDefinitions.mockResolvedValue({
        data: [
          giftMessage,
          { ...giftMessage, id: "cfdef_2", field_type: "json" },
        ],
      });
      mockClient.request.mockResolvedValue({
        custom_fields: [{ key: "checkout.gift_message", value: "Love you" }],
      });

      const result = await getCheckoutOrderFields("order-1");

      expect(listDefinitions).toHaveBeenCalledWith(
        { resource_type_eq: "order", limit: 100, page: 1 },
        expect.objectContaining({ locale: "en" }),
      );
      expect(mockClient.request).toHaveBeenCalledWith(
        "GET",
        "/carts/order-1",
        expect.objectContaining({
          spreeToken: "order-token-123",
          params: { expand: "custom_fields" },
        }),
      );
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
      mockClient.request.mockResolvedValue({ custom_fields: [] });

      const result = await getCheckoutOrderFields("order-1");

      expect(listDefinitions).toHaveBeenCalledWith(
        { resource_type_eq: "order", limit: 100, page: 2 },
        expect.anything(),
      );
      expect(result.definitions).toEqual([giftMessage, deliveryNote]);
    });

    it("reads no cart for a store that asks for nothing", async () => {
      listDefinitions.mockResolvedValue({ data: [] });

      const result = await getCheckoutOrderFields("order-1");

      expect(mockClient.request).not.toHaveBeenCalled();
      expect(result).toEqual({ definitions: [], values: {}, failed: false });
    });

    it("reports a failed read instead of asking for nothing", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      listDefinitions.mockRejectedValue(new Error("Server error"));

      await expect(getCheckoutOrderFields("order-1")).resolves.toEqual({
        definitions: [],
        values: {},
        failed: true,
      });
    });

    it("reports a failed later page instead of the fields read before it", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      listDefinitions.mockImplementation((params: { page: number }) =>
        params.page === 2
          ? Promise.reject(new Error("Server error"))
          : Promise.resolve({ data: [giftMessage], meta: { pages: 2 } }),
      );

      await expect(getCheckoutOrderFields("order-1")).resolves.toEqual({
        definitions: [],
        values: {},
        failed: true,
      });
    });

    it("reports failed saved values instead of showing the fields blank", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      listDefinitions.mockResolvedValue({ data: [giftMessage] });
      mockClient.request.mockRejectedValue(new Error("Server error"));

      await expect(getCheckoutOrderFields("order-1")).resolves.toMatchObject({
        failed: true,
      });
    });
  });

  describe("updateCartCustomFields", () => {
    it("writes the values to the cart", async () => {
      mockClient.carts.update.mockResolvedValue(mockOrder);

      const result = await updateCartCustomFields("order-1", [
        { key: "checkout.gift_message", value: "Love you" },
      ]);

      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-1",
        {
          custom_fields: [{ key: "checkout.gift_message", value: "Love you" }],
        },
        expect.objectContaining({ spreeToken: "order-token-123" }),
      );
      expect(result).toEqual({ success: true, cart: mockOrder });
    });

    it("names each refused field by its key", async () => {
      const error = new SpreeError(
        {
          error: { code: "validation_error", message: "Validation failed" },
        } as ConstructorParameters<typeof SpreeError>[0],
        422,
      );
      Object.assign(error, {
        details: {
          "custom_fields.checkout.gift_message": [
            { code: "too_long", message: "Gift message is too long" },
          ],
          email: ["is invalid"],
        },
      });
      mockClient.carts.update.mockRejectedValue(error);

      const result = await updateCartCustomFields("order-1", [
        { key: "checkout.gift_message", value: "x".repeat(300) },
      ]);

      expect(result).toEqual({
        success: false,
        error: "Validation failed",
        fieldErrors: {
          "checkout.gift_message": ["Gift message is too long"],
        },
        fieldsChanged: false,
      });
    });

    it("names a field refused by its place in the request, and says the fields changed", async () => {
      const error = new SpreeError(
        {
          error: { code: "validation_error", message: "Validation failed" },
        } as ConstructorParameters<typeof SpreeError>[0],
        422,
      );
      Object.assign(error, {
        details: {
          "custom_fields[1].key": ["This field can't be filled in"],
        },
      });
      mockClient.carts.update.mockRejectedValue(error);

      const result = await updateCartCustomFields("order-1", [
        { key: "checkout.gift_message", value: "Love you" },
        { key: "checkout.retired_note", value: "Hi" },
      ]);

      expect(result).toEqual({
        success: false,
        error: "Validation failed",
        fieldErrors: {
          "checkout.retired_note": ["This field can't be filled in"],
        },
        fieldsChanged: true,
      });
    });
  });

  describe("updateCartMarket", () => {
    it("updates the cart the browser holds now, not the one the page read", async () => {
      const { requireCartId } = await import("@/lib/spree");
      vi.mocked(requireCartId).mockClear();
      vi.mocked(requireCartId).mockResolvedValueOnce("order-2");
      mockClient.carts.update.mockResolvedValue(mockOrder);

      await updateCartMarket("order-1", { currency: "EUR", locale: "de" });

      expect(requireCartId).toHaveBeenCalledWith("dtc");
      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-2",
        { currency: "EUR", locale: "de" },
        expect.anything(),
      );
    });

    it("returns success with updated order", async () => {
      const updatedOrder = { ...mockOrder, currency: "EUR", locale: "de" };
      mockClient.carts.update.mockResolvedValue(updatedOrder);

      const result = await updateCartMarket("order-1", {
        currency: "EUR",
        locale: "de",
      });

      expect(mockClient.carts.update).toHaveBeenCalledWith(
        "order-1",
        { currency: "EUR", locale: "de" },
        {
          spreeToken: "order-token-123",
          token: undefined,
          signal: expect.any(AbortSignal),
        },
      );
      expect(result).toEqual({ success: true, cart: updatedOrder });
    });

    it("gives up on a stalled request instead of hanging the switch", async () => {
      const deadline = new AbortController();
      const timeout = vi
        .spyOn(AbortSignal, "timeout")
        .mockReturnValue(deadline.signal);
      mockClient.carts.update.mockImplementation(
        (_id, _params, { signal }: { signal: AbortSignal }) =>
          new Promise((_, reject) => {
            signal.addEventListener("abort", () => reject(signal.reason));
          }),
      );

      const result = updateCartMarket("order-1", {
        currency: "EUR",
        locale: "de",
      });
      await vi.waitFor(() =>
        expect(mockClient.carts.update).toHaveBeenCalled(),
      );
      deadline.abort(new Error("Timed out"));

      expect(await result).toEqual({ success: false, error: "Timed out" });
      timeout.mockRestore();
    });

    it("returns error on failure", async () => {
      mockClient.carts.update.mockRejectedValue(
        new Error("Currency not supported"),
      );

      const result = await updateCartMarket("order-1", {
        currency: "JPY",
        locale: "en",
      });

      expect(result).toEqual({
        success: false,
        error: "Currency not supported",
      });
    });

    it("returns fallback message for non-Error throws", async () => {
      mockClient.carts.update.mockRejectedValue("unexpected");

      const result = await updateCartMarket("order-1", {
        currency: "EUR",
        locale: "de",
      });

      expect(result).toEqual({
        success: false,
        error: "Failed to update order market",
      });
    });
  });

  describe("updateOtherCartsMarket", () => {
    const params = { currency: "EUR", locale: "de" } as const;

    beforeEach(async () => {
      const spree = await import("@/lib/spree");
      vi.mocked(spree.isWholesaleEnabled).mockReturnValue(true);
      vi.mocked(spree.getCartId).mockImplementation(async (surface = "dtc") =>
        surface === "wholesale" ? "cart-w" : "cart-r",
      );
      vi.mocked(spree.requireCartId).mockImplementation(
        async (surface = "dtc") =>
          surface === "wholesale" ? "cart-w" : "cart-r",
      );
      mockClient.carts.update.mockResolvedValue(mockOrder);
    });

    afterEach(async () => {
      const spree = await import("@/lib/spree");
      vi.mocked(spree.isWholesaleEnabled).mockReturnValue(false);
      vi.mocked(spree.getCartId).mockImplementation(async (surface = "dtc") =>
        surface === "wholesale" ? undefined : "order-1",
      );
      vi.mocked(spree.requireCartId).mockReset().mockResolvedValue("order-1");
    });

    it.each([
      ["retail", "cart-w", "cart-r"],
      ["wholesale", "cart-r", "cart-w"],
    ])("updates the %s cart the page doesn't show", async (_, shown, other) => {
      await updateOtherCartsMarket(shown, params);

      expect(mockClient.carts.update).toHaveBeenCalledOnce();
      expect(mockClient.carts.update).toHaveBeenCalledWith(
        other,
        params,
        expect.anything(),
      );
    });

    it("does not throw when the other cart can't be updated", async () => {
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});
      mockClient.carts.update.mockRejectedValue(new Error("Not supported"));

      await expect(
        updateOtherCartsMarket("cart-w", params),
      ).resolves.toBeUndefined();
      expect(logged).toHaveBeenCalledOnce();
      logged.mockRestore();
    });
  });

  describe("selectDeliveryRate", () => {
    it("returns success", async () => {
      mockClient.carts.fulfillments.update.mockResolvedValue(undefined);

      const result = await selectDeliveryRate("order-1", "ship-1", "rate-1");

      expect(mockClient.carts.fulfillments.update).toHaveBeenCalledWith(
        "order-1",
        "ship-1",
        { selected_delivery_rate_id: "rate-1" },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true });
    });

    it("returns error on failure", async () => {
      mockClient.carts.fulfillments.update.mockRejectedValue(
        new Error("Rate not available"),
      );

      const result = await selectDeliveryRate("order-1", "ship-1", "rate-1");

      expect(result).toEqual({
        success: false,
        error: "Rate not available",
      });
    });
  });

  describe("applyCode", () => {
    it("returns a refusal for a cart this browser no longer holds", async () => {
      const { requireCartId } = await import("@/lib/spree");
      vi.mocked(requireCartId).mockRejectedValueOnce(
        new Error("Reload the page"),
      );

      const result = await applyCode("order-1", "SAVE10");

      expect(result).toEqual({ success: false, error: "Reload the page" });
      expect(mockClient.carts.discountCodes.apply).not.toHaveBeenCalled();
      expect(mockClient.carts.giftCards.apply).not.toHaveBeenCalled();
    });

    it("applies discount code when valid", async () => {
      mockClient.carts.discountCodes.apply.mockResolvedValue(mockOrder);

      const result = await applyCode("order-1", "SAVE10");

      expect(result).toEqual({
        success: true,
        cart: mockOrder,
        type: "discount",
      });
      expect(mockClient.carts.giftCards.apply).not.toHaveBeenCalled();
    });

    it("falls back to gift card when discount code returns 422", async () => {
      const { SpreeError } = await import("@spree/sdk");
      mockClient.carts.discountCodes.apply.mockRejectedValue(
        new SpreeError(
          {
            error: { code: "processing_error", message: "Coupon not found" },
          },
          422,
        ),
      );
      mockClient.carts.giftCards.apply.mockResolvedValue(mockOrder);

      const result = await applyCode("order-1", "GC-ABCD-1234");

      expect(result).toEqual({
        success: true,
        cart: mockOrder,
        type: "gift_card",
      });
    });

    it("returns error when both discount and gift card fail", async () => {
      const { SpreeError } = await import("@spree/sdk");
      mockClient.carts.discountCodes.apply.mockRejectedValue(
        new SpreeError(
          {
            error: { code: "processing_error", message: "Coupon not found" },
          },
          422,
        ),
      );
      mockClient.carts.giftCards.apply.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "gift_card_not_found",
              message: "Gift card not found",
            },
          },
          404,
        ),
      );

      const result = await applyCode("order-1", "INVALID");

      expect(result).toEqual({
        success: false,
        error: "Coupon not found",
      });
    });

    it("shows backend gift card error when gift card is expired", async () => {
      const { SpreeError } = await import("@spree/sdk");
      mockClient.carts.discountCodes.apply.mockRejectedValue(
        new SpreeError(
          {
            error: { code: "processing_error", message: "Coupon not found" },
          },
          422,
        ),
      );
      mockClient.carts.giftCards.apply.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "gift_card_expired",
              message: "The Gift Card has expired.",
            },
          },
          422,
        ),
      );

      const result = await applyCode("order-1", "EXPIRED-GC");

      expect(result).toEqual({
        success: false,
        error: "The Gift Card has expired.",
      });
    });

    it("does not fall back to gift card on network errors", async () => {
      mockClient.carts.discountCodes.apply.mockRejectedValue(
        new Error("Network error"),
      );

      const result = await applyCode("order-1", "SAVE10");

      expect(result).toEqual({ success: false, error: "Network error" });
      expect(mockClient.carts.giftCards.apply).not.toHaveBeenCalled();
    });

    it("does not fall back to gift card on 500 errors", async () => {
      const { SpreeError } = await import("@spree/sdk");
      mockClient.carts.discountCodes.apply.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "internal_error",
              message: "Internal server error",
            },
          },
          500,
        ),
      );

      const result = await applyCode("order-1", "SAVE10");

      expect(result).toEqual({
        success: false,
        error: "Internal server error",
      });
      expect(mockClient.carts.giftCards.apply).not.toHaveBeenCalled();
    });
  });

  describe("removeDiscountCode", () => {
    it("returns success with order", async () => {
      mockClient.carts.discountCodes.remove.mockResolvedValue(mockOrder);

      const result = await removeDiscountCode("order-1", "SAVE10");

      expect(mockClient.carts.discountCodes.remove).toHaveBeenCalledWith(
        "order-1",
        "SAVE10",
        {
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, cart: mockOrder });
    });

    it("returns error on failure", async () => {
      mockClient.carts.discountCodes.remove.mockRejectedValue(
        new Error("Promotion not found"),
      );

      const result = await removeDiscountCode("order-1", "SAVE10");

      expect(result).toEqual({
        success: false,
        error: "Promotion not found",
      });
    });
  });

  describe("removeGiftCard", () => {
    it("returns success with order", async () => {
      mockClient.carts.giftCards.remove.mockResolvedValue(mockOrder);

      const result = await removeGiftCard("order-1", "gc_abc123");

      expect(mockClient.carts.giftCards.remove).toHaveBeenCalledWith(
        "order-1",
        "gc_abc123",
        {
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, cart: mockOrder });
    });

    it("returns error on failure", async () => {
      mockClient.carts.giftCards.remove.mockRejectedValue(
        new Error("Gift card not found"),
      );

      const result = await removeGiftCard("order-1", "gc_abc123");

      expect(result).toEqual({
        success: false,
        error: "Gift card not found",
      });
    });
  });
});
