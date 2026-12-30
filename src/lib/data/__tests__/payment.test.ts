import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    payments: {
      create: vi.fn(),
    },
    paymentSessions: {
      create: vi.fn(),
      update: vi.fn(),
      get: vi.fn(),
      complete: vi.fn(),
    },
  },
  orders: {
    get: vi.fn(),
  },
  // Completion goes through it.
  request: vi.fn(),
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getCartToken: vi.fn().mockResolvedValue("order-token-123"),
  getCartId: vi.fn().mockResolvedValue("cart-1"),
  getAccessToken: vi.fn().mockResolvedValue(undefined),
  setCartCookies: vi.fn(),
  clearCartCookies: vi.fn(),
  getCartOptions: vi.fn().mockResolvedValue({
    spreeToken: "order-token-123",
    token: undefined,
  }),
  requireCartId: vi.fn().mockResolvedValue("cart-1"),
  holdsAnotherCart: vi.fn().mockResolvedValue(false),
  CART_MISMATCH_MESSAGE: "Reload the page",
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

import {
  completeCheckoutOrder,
  completeCheckoutPaymentSession,
  confirmPaymentAndCompleteCart,
  createCheckoutPaymentSession,
  createDirectPayment,
  getCheckoutPaymentSession,
  updateCheckoutPaymentSession,
} from "@/lib/data/payment";

const mockSession = {
  id: "session-1",
  status: "pending",
  external_data: { client_secret: "pi_secret_123" },
};

const mockOrder = {
  id: "cart-1",
  number: "R100",
  current_step: "complete",
};

// What a marketplace cart spanning two sellers completes into.
const mockOrderGroup = {
  id: "og_1",
  number: "R100",
  orders: [
    { id: "or_1", number: "R100-1" },
    { id: "or_2", number: "R100-2" },
  ],
};

describe("payment server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.orders.get.mockRejectedValue(
      Object.assign(new Error("Not found"), { status: 404 }),
    );
  });

  describe("createCheckoutPaymentSession", () => {
    it("returns success with session", async () => {
      mockClient.carts.paymentSessions.create.mockResolvedValue(mockSession);

      const result = await createCheckoutPaymentSession("cart-1", "pm-1");

      expect(mockClient.carts.paymentSessions.create).toHaveBeenCalledWith(
        "cart-1",
        { payment_method_id: "pm-1" },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, session: mockSession });
    });

    it("passes external_data when provided", async () => {
      mockClient.carts.paymentSessions.create.mockResolvedValue(mockSession);

      await createCheckoutPaymentSession("cart-1", "pm-1", {
        stripe_payment_method_id: "spm_123",
      });

      expect(mockClient.carts.paymentSessions.create).toHaveBeenCalledWith(
        "cart-1",
        {
          payment_method_id: "pm-1",
          external_data: { stripe_payment_method_id: "spm_123" },
        },
        { spreeToken: "order-token-123", token: undefined },
      );
    });

    it("returns error on failure", async () => {
      mockClient.carts.paymentSessions.create.mockRejectedValue(
        new Error("Gateway unavailable"),
      );

      const result = await createCheckoutPaymentSession("cart-1", "pm-1");

      expect(result).toEqual({
        success: false,
        error: "Gateway unavailable",
      });
    });
  });

  describe("updateCheckoutPaymentSession", () => {
    it("patches the session with the amount due", async () => {
      mockClient.carts.paymentSessions.update.mockResolvedValue(mockSession);

      const result = await updateCheckoutPaymentSession("cart-1", "session-1", {
        amount: "40.00",
      });

      expect(mockClient.carts.paymentSessions.update).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        { amount: "40.00" },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, session: mockSession });
    });

    it("submits with no amount, so the backend makes the session payable at the amount it holds", async () => {
      const payable = {
        ...mockSession,
        external_data: { session_data: "Ab02b4c0!PAYABLE", payable: true },
      };
      mockClient.carts.paymentSessions.update.mockResolvedValue(payable);

      const result = await updateCheckoutPaymentSession("cart-1", "session-1", {
        external_data: { submit: true },
      });

      expect(mockClient.carts.paymentSessions.update).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        { external_data: { submit: true } },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, session: payable });
    });

    it("returns error when the backend refuses a new amount", async () => {
      mockClient.carts.paymentSessions.update.mockRejectedValue(
        new Error("This Adyen session can no longer change its amount."),
      );

      const result = await updateCheckoutPaymentSession("cart-1", "session-1", {
        amount: "41.00",
      });

      expect(result).toMatchObject({ success: false });
    });
  });

  describe("createDirectPayment", () => {
    it("returns the cart the payment was written to, not the one the client named", async () => {
      const payment = { id: "pay-1" };
      const cart = { id: "cart-1", total: "12.00" };
      mockClient.carts.payments.create.mockResolvedValue(payment);
      mockClient.carts.get.mockResolvedValue(cart);

      const result = await createDirectPayment("cart-stale", "pm-1");

      expect(mockClient.carts.payments.create).toHaveBeenCalledWith(
        "cart-1",
        { payment_method_id: "pm-1" },
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(mockClient.carts.get).toHaveBeenCalledWith(
        "cart-1",
        expect.anything(),
      );
      expect(result).toEqual({ success: true, payment, cart });
    });
  });

  describe("getCheckoutPaymentSession", () => {
    it("returns success with session", async () => {
      mockClient.carts.paymentSessions.get.mockResolvedValue(mockSession);

      const result = await getCheckoutPaymentSession("cart-1", "session-1");

      expect(mockClient.carts.paymentSessions.get).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, session: mockSession });
    });

    it("returns error on failure", async () => {
      mockClient.carts.paymentSessions.get.mockRejectedValue(
        new Error("Not found"),
      );

      const result = await getCheckoutPaymentSession("cart-1", "session-1");

      expect(result).toEqual({ success: false, error: "Not found" });
    });
  });

  describe("completeCheckoutPaymentSession", () => {
    it("returns success with session", async () => {
      const completedSession = { ...mockSession, status: "completed" };
      mockClient.carts.paymentSessions.complete.mockResolvedValue(
        completedSession,
      );

      const result = await completeCheckoutPaymentSession(
        "cart-1",
        "session-1",
      );

      expect(mockClient.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        undefined,
        { spreeToken: "order-token-123", token: undefined },
      );
      expect(result).toEqual({ success: true, session: completedSession });
    });

    it("returns error on failure", async () => {
      mockClient.carts.paymentSessions.complete.mockRejectedValue(
        new Error("Session expired"),
      );

      const result = await completeCheckoutPaymentSession(
        "cart-1",
        "session-1",
      );

      expect(result).toEqual({ success: false, error: "Session expired" });
    });
  });

  describe("completeCheckoutOrder", () => {
    it("places no order from a tab whose cart was replaced", async () => {
      const { holdsAnotherCart } = await import("@/lib/spree");
      vi.mocked(holdsAnotherCart).mockResolvedValueOnce(true);

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({ success: false, error: "Reload the page" });
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it("never completes with a replaced cart's token, also with no cart held", async () => {
      const { getCartOptions } = await import("@/lib/spree");
      vi.mocked(getCartOptions).mockClear();
      mockClient.request.mockResolvedValue(mockOrder);

      await completeCheckoutOrder("cart-1");

      // Naming the cart is what asks for a replaced cart's token.
      expect(vi.mocked(getCartOptions).mock.calls).toEqual([[]]);
    });

    it("does not read a refusal as placed when the browser holds another cart", async () => {
      const { holdsAnotherCart } = await import("@/lib/spree");
      vi.mocked(holdsAnotherCart).mockResolvedValueOnce(true);
      mockClient.request.mockRejectedValue({ status: 403 });
      mockClient.orders.get.mockRejectedValue(new Error("Not found"));

      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(result).toEqual({ success: false, error: "Reload the page" });
    });

    it("returns success with order", async () => {
      mockClient.request.mockResolvedValue(mockOrder);

      const result = await completeCheckoutOrder("cart-1");

      expect(mockClient.request).toHaveBeenCalledWith(
        "POST",
        "/carts/cart-1/complete",
        {
          params: { expand: "custom_fields,orders.custom_fields" },
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, order: mockOrder });
    });

    it("returns the order group when the checkout was split by seller", async () => {
      mockClient.request.mockResolvedValue(mockOrderGroup);

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({ success: true, order: mockOrderGroup });
    });

    it("treats 403 as success (order already completed)", async () => {
      const spreeError = Object.assign(new Error("Not authorized"), {
        status: 403,
      });
      mockClient.request.mockRejectedValue(spreeError);

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({ success: true, order: null });
    });

    it("treats 422 as success when the order was placed by a concurrent request", async () => {
      const spreeError = Object.assign(new Error("Unprocessable Content"), {
        status: 422,
      });
      mockClient.request.mockRejectedValue(spreeError);
      mockClient.orders.get.mockResolvedValue(mockOrder);

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({ success: true, order: mockOrder });
    });

    it("returns the refusal when a 422 left no order behind", async () => {
      const spreeError = Object.assign(
        new Error("Regional Mug cannot be delivered to the selected address"),
        { status: 422 },
      );
      mockClient.request.mockRejectedValue(spreeError);

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({
        success: false,
        error: "Regional Mug cannot be delivered to the selected address",
        code: null,
      });
    });

    it("returns error on non-403 failure", async () => {
      mockClient.request.mockRejectedValue(new Error("Payment required"));

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({ success: false, error: "Payment required" });
    });

    it("returns fallback message for non-Error throws", async () => {
      mockClient.request.mockRejectedValue("unexpected");

      const result = await completeCheckoutOrder("cart-1");

      expect(result).toEqual({
        success: false,
        error: "Failed to complete order",
      });
    });
  });

  describe("confirmPaymentAndCompleteCart", () => {
    it("passes cartId to getCart for explicit lookup", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "complete",
      });

      await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(mockClient.carts.get).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: undefined,
      });
    });

    it("succeeds when cart is already complete", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "complete",
      });

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      // A cart is not the placed order: the thank-you page loads that itself.
      expect(result).toEqual({ success: true, order: null });
      expect(mockClient.carts.paymentSessions.complete).not.toHaveBeenCalled();
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it("completes payment session then completes the order", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.carts.paymentSessions.complete.mockResolvedValue({
        id: "session-1",
        status: "completed",
      });
      mockClient.request.mockResolvedValue(mockOrder);

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(mockClient.carts.paymentSessions.complete).toHaveBeenCalled();
      expect(mockClient.request).toHaveBeenCalledWith(
        "POST",
        "/carts/cart-1/complete",
        {
          params: { expand: "custom_fields,orders.custom_fields" },
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, order: mockOrder });
    });

    it("returns error when payment session fails", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.carts.paymentSessions.complete.mockResolvedValue({
        id: "session-1",
        status: "failed",
      });

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(result).toEqual({
        success: false,
        error: "Payment was not successful. Please try again.",
      });
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it("skips session completion when no session ID provided", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.request.mockResolvedValue(mockOrder);

      const result = await confirmPaymentAndCompleteCart("cart-1");

      expect(mockClient.carts.paymentSessions.complete).not.toHaveBeenCalled();
      expect(mockClient.request).toHaveBeenCalledWith(
        "POST",
        "/carts/cart-1/complete",
        {
          params: { expand: "custom_fields,orders.custom_fields" },
          spreeToken: "order-token-123",
          token: undefined,
        },
      );
      expect(result).toEqual({ success: true, order: mockOrder });
    });

    it("returns success when cart is not found (already completed by webhook)", async () => {
      mockClient.carts.get.mockRejectedValue(
        new SpreeError(
          { error: { code: "record_not_found", message: "Not found" } },
          404,
        ),
      );
      mockClient.request.mockRejectedValue(new Error("Not found"));

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(mockClient.carts.paymentSessions.complete).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, order: null });
    });

    it("does not report an unreadable cart as placed when the browser holds another", async () => {
      const { holdsAnotherCart } = await import("@/lib/spree");
      vi.mocked(holdsAnotherCart).mockResolvedValueOnce(true);
      mockClient.carts.get.mockRejectedValue(new Error("Forbidden"));

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(result).toEqual({ success: false, error: "Reload the page" });
    });

    it("finishes the paid cart when the browser holds another one now", async () => {
      const { holdsAnotherCart, requireCartId } = await import("@/lib/spree");
      vi.mocked(requireCartId).mockRejectedValue(new Error("Reload the page"));
      vi.mocked(holdsAnotherCart).mockResolvedValue(true);
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });
      mockClient.request.mockResolvedValue(mockOrder);

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(mockClient.carts.paymentSessions.complete.mock.calls[0][0]).toBe(
        "cart-1",
      );
      expect(result).toEqual({ success: true, order: mockOrder });
      vi.mocked(requireCartId).mockReset().mockResolvedValue("cart-1");
      vi.mocked(holdsAnotherCart).mockReset().mockResolvedValue(false);
    });

    it("returns error when complete throws non-403 error", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      mockClient.request.mockRejectedValue(
        new Error("Order cannot be completed"),
      );

      const result = await confirmPaymentAndCompleteCart("cart-1");

      expect(result).toEqual({
        success: false,
        error: "Order cannot be completed",
      });
    });

    it("treats 403 from complete as success (order already completed)", async () => {
      mockClient.carts.get.mockResolvedValue({
        id: "cart-1",
        current_step: "payment",
      });
      const spreeError = Object.assign(new Error("Not authorized"), {
        status: 403,
      });
      mockClient.request.mockRejectedValue(spreeError);

      const result = await confirmPaymentAndCompleteCart("cart-1");

      expect(result).toEqual({ success: true, order: null });
    });

    it("does not take a cart it could not read for a placed order", async () => {
      mockClient.carts.get.mockRejectedValue(new Error("fetch failed"));

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(result).toEqual({
        success: false,
        error: "Couldn't confirm your order yet. Please try again in a moment.",
      });
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it("finds the placed order also when the cart can't be read", async () => {
      mockClient.carts.get.mockRejectedValue(new Error("fetch failed"));
      mockClient.orders.get.mockResolvedValue(mockOrder);

      const result = await confirmPaymentAndCompleteCart("cart-1", "session-1");

      expect(result).toEqual({ success: true, order: mockOrder });
    });
  });
});
