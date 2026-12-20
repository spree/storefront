import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cartTokensOf } from "../context";
import { CART_OPTIONS, testContext } from "../test/context";
import {
  completePaymentSession,
  confirmPaymentAndComplete,
  createPayment,
  createPaymentSession,
  deleteCreditCard,
  getPaymentSession,
  listCreditCards,
  updatePaymentSession,
} from "./index";

const client = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    complete: vi.fn(),
    payments: { create: vi.fn() },
    paymentSessions: {
      create: vi.fn(),
      update: vi.fn(),
      get: vi.fn(),
      complete: vi.fn(),
    },
  },
  channel: { get: vi.fn() },
  orders: { get: vi.fn() },
  customer: { creditCards: { list: vi.fn(), delete: vi.fn() } },
};

const session = {
  id: "session-1",
  status: "pending",
  external_data: { client_secret: "pi_secret_123" },
};
const cart = { id: "cart-1", current_step: "payment" };
const order = { id: "or_1", number: "R100" };

describe("payment", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    client.orders.get.mockRejectedValue(
      new SpreeError(
        { error: { code: "not_found", message: "Not found" } },
        404,
      ),
    );
  });

  describe("payment sessions", () => {
    it("opens a session and reads the cart back", async () => {
      client.carts.paymentSessions.create.mockResolvedValue(session);
      client.carts.get.mockResolvedValue(cart);

      const result = await createPaymentSession(testContext(client), "pm-1");

      expect(client.carts.paymentSessions.create).toHaveBeenCalledWith(
        "cart-1",
        { payment_method_id: "pm-1" },
        CART_OPTIONS,
      );
      expect(client.carts.get).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: undefined,
      });
      expect(result).toEqual({ session, cart, tokens: undefined });
    });

    it("passes the gateway's external data", async () => {
      client.carts.paymentSessions.create.mockResolvedValue(session);

      await createPaymentSession(testContext(client), "pm-1", {
        stripe_payment_method_id: "pm_card",
      });

      expect(client.carts.paymentSessions.create).toHaveBeenCalledWith(
        "cart-1",
        {
          payment_method_id: "pm-1",
          external_data: { stripe_payment_method_id: "pm_card" },
        },
        CART_OPTIONS,
      );
    });

    it("reads back the cart the write went to, with an adopted cart's token", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ id: "cart-7", token: "t7" }],
      });
      client.carts.paymentSessions.create.mockResolvedValue(session);

      await createPaymentSession(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "pm-1",
      );

      expect(client.carts.get).toHaveBeenCalledWith("cart-7", {
        spreeToken: "t7",
        token: "jwt",
      });
    });

    it("carries an adopted cart's tokens on a refused session", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ id: "cart-7", token: "t7" }],
      });
      client.carts.paymentSessions.create.mockRejectedValue(
        new Error("Gateway error"),
      );

      const error = await createPaymentSession(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "pm-1",
      ).catch((caught: unknown) => caught);

      expect(client.carts.paymentSessions.create).toHaveBeenCalledWith(
        "cart-7",
        { payment_method_id: "pm-1" },
        { spreeToken: "t7", token: "jwt", locale: "en" },
      );
      expect(cartTokensOf(error)).toEqual({
        type: "set",
        cartId: "cart-7",
        spreeToken: "t7",
      });
    });

    it("brings a session up to date, with or without a new amount", async () => {
      client.carts.paymentSessions.update.mockResolvedValue(session);

      await updatePaymentSession(testContext(client), "session-1", {
        amount: "99.00",
      });
      await updatePaymentSession(testContext(client), "session-1");

      expect(client.carts.paymentSessions.update).toHaveBeenNthCalledWith(
        1,
        "cart-1",
        "session-1",
        { amount: "99.00" },
        CART_OPTIONS,
      );
      expect(client.carts.paymentSessions.update).toHaveBeenNthCalledWith(
        2,
        "cart-1",
        "session-1",
        {},
        CART_OPTIONS,
      );
    });

    it("reads and completes a session", async () => {
      client.carts.paymentSessions.get.mockResolvedValue(session);
      client.carts.paymentSessions.complete.mockResolvedValue({
        ...session,
        status: "completed",
      });

      await expect(
        getPaymentSession(testContext(client), "session-1"),
      ).resolves.toEqual({ session, tokens: undefined });
      await completePaymentSession(testContext(client), "session-1", {
        session_result: "ok",
      });

      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        { session_result: "ok" },
        CART_OPTIONS,
      );
    });

    it("lets the API's refusal through", async () => {
      client.carts.paymentSessions.get.mockRejectedValue(
        new Error("Not found"),
      );

      await expect(
        getPaymentSession(testContext(client), "session-1"),
      ).rejects.toThrow("Not found");
    });
  });

  describe("createPayment", () => {
    it("adds a payment and returns the cart it was written to", async () => {
      const payment = { id: "py_1" };
      client.carts.payments.create.mockResolvedValue(payment);
      client.carts.get.mockResolvedValue(cart);

      const result = await createPayment(testContext(client), "pm-check");

      expect(client.carts.payments.create).toHaveBeenCalledWith(
        "cart-1",
        { payment_method_id: "pm-check" },
        CART_OPTIONS,
      );
      expect(result).toEqual({ payment, cart, tokens: undefined });
    });
  });

  describe("confirmPaymentAndComplete", () => {
    it("reads the cart by its id", async () => {
      client.carts.get.mockResolvedValue({ ...cart, current_step: "complete" });

      await confirmPaymentAndComplete(testContext(client), "cart-1", {
        sessionId: "session-1",
      });

      expect(client.carts.get).toHaveBeenCalledWith("cart-1", {
        spreeToken: "order-token-123",
        token: undefined,
      });
    });

    it("needs nothing more for a cart already complete", async () => {
      client.carts.get.mockResolvedValue({ ...cart, current_step: "complete" });

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
        { sessionId: "session-1" },
      );

      expect(result).toEqual({ success: true, order: null, staleCart: false });
      expect(client.carts.paymentSessions.complete).not.toHaveBeenCalled();
      expect(client.carts.complete).not.toHaveBeenCalled();
    });

    it("completes the session, then places the order", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.paymentSessions.complete.mockResolvedValue({
        id: "session-1",
        status: "completed",
      });
      client.carts.complete.mockResolvedValue(order);

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
        { sessionId: "session-1", sessionResult: "authorised" },
      );

      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        { session_result: "authorised" },
        CART_OPTIONS,
      );
      expect(client.carts.complete).toHaveBeenCalledWith(
        "cart-1",
        CART_OPTIONS,
      );
      expect(result).toEqual({
        success: true,
        order,
        staleCart: true,
        tokens: undefined,
      });
    });

    it("completes the session and the order on the confirmed cart", async () => {
      client.carts.get.mockResolvedValue({ ...cart, id: "cart-9" });
      client.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });
      client.carts.complete.mockResolvedValue(order);

      // The remembered cart is another one: the confirmed cart still wins.
      await confirmPaymentAndComplete(testContext(client), "cart-9", {
        sessionId: "session-1",
      });

      expect(client.carts.list).not.toHaveBeenCalled();
      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-9",
        "session-1",
        undefined,
        CART_OPTIONS,
      );
      expect(client.carts.complete).toHaveBeenCalledWith(
        "cart-9",
        CART_OPTIONS,
      );
    });

    it("hands a gateway's redirect result to its session", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });
      client.carts.complete.mockResolvedValue(order);

      await confirmPaymentAndComplete(testContext(client), "cart-1", {
        redirectResult: "Ab02b4c0",
        redirectSessionId: "adyen-session",
      });

      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "adyen-session",
        { external_data: { redirect_result: "Ab02b4c0" } },
        CART_OPTIONS,
      );
    });

    it("sends a redirect result to its session when the session id is empty", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });
      client.carts.complete.mockResolvedValue(order);

      await confirmPaymentAndComplete(testContext(client), "cart-1", {
        sessionId: "",
        redirectResult: "Ab02b4c0",
        redirectSessionId: "adyen-session",
      });

      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "adyen-session",
        { external_data: { redirect_result: "Ab02b4c0" } },
        CART_OPTIONS,
      );
    });

    it("stops when the gateway reports the payment failed", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.paymentSessions.complete.mockResolvedValue({
        status: "failed",
      });

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
        { sessionId: "session-1" },
      );

      expect(result).toMatchObject({
        success: false,
        error: "Payment was not successful. Please try again.",
      });
      expect(client.carts.complete).not.toHaveBeenCalled();
    });

    it("places the order with no session to complete", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.complete.mockResolvedValue(order);

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
      );

      expect(client.carts.paymentSessions.complete).not.toHaveBeenCalled();
      expect(result).toMatchObject({ success: true, order });
    });

    it("counts a cart that is gone as completed meanwhile", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
        { sessionId: "session-1" },
      );

      expect(client.carts.complete).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, order: null, staleCart: false });
    });

    it("returns the order a webhook placed meanwhile", async () => {
      client.carts.get.mockRejectedValue(new Error("Not found"));
      client.orders.get.mockResolvedValue(order);

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
      );

      expect(result).toEqual({ success: true, order, staleCart: false });
    });

    it("reports a refused completion, and counts a 403 as placed", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.complete.mockRejectedValueOnce(
        new Error("Order cannot be completed"),
      );
      expect(
        await confirmPaymentAndComplete(testContext(client), "cart-1"),
      ).toMatchObject({ success: false, error: "Order cannot be completed" });

      client.carts.complete.mockRejectedValueOnce(
        Object.assign(new Error("Not authorized"), { status: 403 }),
      );
      expect(
        await confirmPaymentAndComplete(testContext(client), "cart-1"),
      ).toMatchObject({ success: true, order: null, staleCart: true });
    });

    it("reports a failed session completion with the fallback message", async () => {
      client.carts.get.mockResolvedValue(cart);
      client.carts.paymentSessions.complete.mockRejectedValue("unexpected");

      const result = await confirmPaymentAndComplete(
        testContext(client),
        "cart-1",
        { sessionId: "session-1" },
      );

      expect(result).toMatchObject({
        success: false,
        error: "Failed to confirm payment. Please try again.",
      });
    });
  });

  describe("saved cards", () => {
    it("lists and deletes the customer's cards with their JWT", async () => {
      client.customer.creditCards.list.mockResolvedValue({ data: [] });
      const context = testContext(client, { token: "jwt", buyerIp: "1.2.3.4" });

      await listCreditCards(context);
      await deleteCreditCard(context, "card_1");

      const options = { token: "jwt", buyerIp: "1.2.3.4" };
      expect(client.customer.creditCards.list).toHaveBeenCalledWith(
        undefined,
        options,
      );
      expect(client.customer.creditCards.delete).toHaveBeenCalledWith(
        "card_1",
        options,
      );
    });
  });
});
