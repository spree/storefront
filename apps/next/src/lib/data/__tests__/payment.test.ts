// The payment actions' own work: picking the surface, writing the cart token
// changes the package returns, invalidating the caches, and keeping tokens
// and internal flags out of the response. The payment logic itself is tested
// in packages/storefront.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkout, payment, settleCartTokens, resolveVerified } = vi.hoisted(
  () => ({
    checkout: { completeOrder: vi.fn() },
    payment: {
      createPaymentSession: vi.fn(),
      updatePaymentSession: vi.fn(),
      getPaymentSession: vi.fn(),
      completePaymentSession: vi.fn(),
      createPayment: vi.fn(),
      confirmPaymentAndComplete: vi.fn(),
    },
    settleCartTokens: vi.fn(
      async (
        _surface: string,
        { tokens: _tokens, ...rest },
        _options?: object,
      ) => rest,
    ),
    resolveVerified: vi.fn(),
  }),
);

vi.mock("@spree/storefront/checkout", () => checkout);
vi.mock("@spree/storefront/payment", () => payment);
vi.mock("@/lib/spree", () => ({
  cacheTagSuffix: (surface: string) =>
    surface === "wholesale" ? "-wholesale" : "",
  getStorefrontContext: vi.fn(async (surface: string) => ({ surface })),
  settleCartTokens,
  // Hands the settled result to settleCartTokens, as the real helper does.
  settleCartCall: async (
    surface: string,
    call: Promise<object>,
    options?: object,
  ) =>
    options
      ? settleCartTokens(surface, await call, options)
      : settleCartTokens(surface, await call),
}));
vi.mock("../checkout", () => ({
  resolveSurfaceForCart: vi.fn().mockResolvedValue("dtc"),
  resolveSurfaceForCheckoutWrite: vi.fn().mockResolvedValue("dtc"),
  resolveSurfaceForCartVerified: resolveVerified,
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { updateTag } from "next/cache";
import {
  completeCheckoutOrder,
  completeCheckoutPaymentSession,
  confirmPaymentAndCompleteCart,
  createCheckoutPaymentSession,
  createDirectPayment,
  getCheckoutPaymentSession,
  updateCheckoutPaymentSession,
} from "@/lib/data/payment";

const session = { id: "session-1", status: "pending" };
const cart = { id: "cart-1" };
const order = { id: "or_1", number: "R100" };
const remember = { type: "set", cartId: "cart-1", spreeToken: "secret" };

describe("payment actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("payment sessions and payments", () => {
    it("opens a session, writes the token change and invalidates checkout", async () => {
      payment.createPaymentSession.mockResolvedValue({
        session,
        cart,
        tokens: remember,
      });

      const result = await createCheckoutPaymentSession("cart-1", "pm-1", {
        a: 1,
      });

      expect(payment.createPaymentSession).toHaveBeenCalledWith(
        { surface: "dtc" },
        "cart-1",
        "pm-1",
        { a: 1 },
      );
      expect(settleCartTokens).toHaveBeenCalledWith("dtc", {
        session,
        cart,
        tokens: remember,
      });
      expect(updateTag).toHaveBeenCalledWith("checkout");
      expect(result).toEqual({ success: true, session, cart });
    });

    it("updates and completes sessions, invalidating checkout", async () => {
      payment.updatePaymentSession.mockResolvedValue({ session, cart });
      payment.completePaymentSession.mockResolvedValue({ session });

      expect(
        await updateCheckoutPaymentSession("cart-1", "session-1", {
          amount: "9.00",
        }),
      ).toEqual({ success: true, session, cart });
      expect(
        await completeCheckoutPaymentSession("cart-1", "session-1"),
      ).toEqual({ success: true, session });
      expect(updateTag).toHaveBeenCalledTimes(2);
    });

    it("reads a session without invalidating anything", async () => {
      payment.getPaymentSession.mockResolvedValue({ session });

      expect(await getCheckoutPaymentSession("cart-1", "session-1")).toEqual({
        success: true,
        session,
      });
      expect(updateTag).not.toHaveBeenCalled();
    });

    it("adds a direct payment", async () => {
      const directPayment = { id: "py_1" };
      payment.createPayment.mockResolvedValue({ payment: directPayment, cart });

      expect(await createDirectPayment("cart-1", "pm-check")).toEqual({
        success: true,
        payment: directPayment,
        cart,
      });
    });

    it("returns errors with the action's fallback message", async () => {
      payment.createPaymentSession.mockRejectedValueOnce(
        new Error("Gateway error"),
      );
      expect(await createCheckoutPaymentSession("cart-1", "pm-1")).toEqual({
        success: false,
        error: "Gateway error",
      });

      payment.getPaymentSession.mockRejectedValueOnce("unexpected");
      expect(await getCheckoutPaymentSession("cart-1", "s")).toEqual({
        success: false,
        error: "Failed to load payment session",
      });
    });
  });

  describe("completeCheckoutOrder", () => {
    it("invalidates checkout and cart once the API answered", async () => {
      checkout.completeOrder.mockResolvedValue({
        success: true,
        order,
        staleCart: true,
        tokens: remember,
      });

      const result = await completeCheckoutOrder("cart-1", "wholesale");

      expect(checkout.completeOrder).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-1",
      );
      expect(updateTag).toHaveBeenCalledWith("checkout-wholesale");
      expect(updateTag).toHaveBeenCalledWith("cart-wholesale");
      expect(result).toEqual({ success: true, order });
    });

    it("leaves the cache alone when the cart did not change", async () => {
      checkout.completeOrder.mockResolvedValue({
        success: false,
        error: "Payment required",
        staleCart: false,
      });

      const result = await completeCheckoutOrder("cart-1");

      expect(updateTag).not.toHaveBeenCalled();
      expect(result).toEqual({ success: false, error: "Payment required" });
    });
  });

  describe("confirmPaymentAndCompleteCart", () => {
    it("fails closed when the cart's surface can't be verified", async () => {
      resolveVerified.mockResolvedValue("unverified");

      const result = await confirmPaymentAndCompleteCart("cart-1", "s");

      expect(payment.confirmPaymentAndComplete).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: false,
        error: "Couldn't confirm your order yet. Please try again in a moment.",
      });
    });

    it("confirms on the verified surface with what the gateway returned", async () => {
      resolveVerified.mockResolvedValue("wholesale");
      payment.confirmPaymentAndComplete.mockResolvedValue({
        success: true,
        order,
        staleCart: true,
      });

      const result = await confirmPaymentAndCompleteCart(
        "cart-1",
        undefined,
        undefined,
        "redirect-result",
        "adyen-session",
      );

      expect(payment.confirmPaymentAndComplete).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-1",
        {
          sessionId: undefined,
          sessionResult: undefined,
          redirectResult: "redirect-result",
          redirectSessionId: "adyen-session",
        },
      );
      expect(updateTag).toHaveBeenCalledWith("cart-wholesale");
      expect(result).toEqual({ success: true, order });
    });
  });
});
