import { beforeEach, describe, expect, it, vi } from "vitest";
import { cartTokensOf } from "../context";
import { CART_OPTIONS, testContext } from "../test/context";
import {
  finalizeExpressCheckout,
  prepareExpressPayment,
  resolveExpressShipping,
  selectExpressRates,
} from "./express";

const client = {
  carts: {
    get: vi.fn(),
    list: vi.fn(),
    update: vi.fn(),
    complete: vi.fn(),
    fulfillments: { update: vi.fn() },
    paymentSessions: { complete: vi.fn() },
  },
  channel: { get: vi.fn() },
  orders: { get: vi.fn() },
};

const cart = { id: "cart-1", current_step: "delivery" };

describe("express checkout", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  describe("resolveExpressShipping", () => {
    it("writes a placeholder address around the sheet's partial one", async () => {
      client.carts.update.mockResolvedValue(cart);
      client.carts.get.mockResolvedValue(cart);

      const result = await resolveExpressShipping(
        testContext(client),
        "cart-1",
        { city: "Berlin", postal_code: "10115", country_code: "DE" },
      );

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        {
          shipping_address: {
            city: "Berlin",
            postal_code: "10115",
            country_code: "DE",
            first_name: "Express",
            last_name: "Checkout",
            address1: "TBD",
            quick_checkout: true,
          },
        },
        CART_OPTIONS,
      );
      expect(result.cart).toBe(cart);
    });

    it("fails when the cart can't be read back", async () => {
      client.carts.update.mockResolvedValue(cart);
      client.carts.get.mockRejectedValue(new Error("gone"));
      client.orders.get.mockRejectedValue(new Error("gone"));

      await expect(
        resolveExpressShipping(testContext(client), "cart-1", {
          city: "Berlin",
          postal_code: "10115",
          country_code: "DE",
        }),
      ).rejects.toThrow("Failed to fetch cart after address update");
    });

    it("names the step when the address write fails without an Error", async () => {
      client.carts.update.mockRejectedValue("unexpected");

      await expect(
        resolveExpressShipping(testContext(client), "cart-1", {
          city: "Berlin",
          postal_code: "10115",
          country_code: "DE",
        }),
      ).rejects.toThrow("Failed to update addresses");
    });
  });

  describe("selectExpressRates", () => {
    it("chooses each rate in order and returns the last cart", async () => {
      client.carts.fulfillments.update
        .mockResolvedValueOnce({ ...cart, step: 1 })
        .mockResolvedValueOnce({ ...cart, step: 2 });

      const result = await selectExpressRates(testContext(client), [
        { fulfillmentId: "f1", rateId: "r1" },
        { fulfillmentId: "f2", rateId: "r2" },
      ]);

      expect(client.carts.fulfillments.update).toHaveBeenCalledTimes(2);
      expect(result.cart).toMatchObject({ step: 2 });
    });

    it("fails with nothing to choose", async () => {
      await expect(selectExpressRates(testContext(client), [])).rejects.toThrow(
        "No fulfillment selections provided",
      );
    });

    it("keeps a cart adopted by an earlier choice when a later one fails", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ id: "cart-9", token: "adopted-token" }],
      });
      client.carts.fulfillments.update
        .mockResolvedValueOnce(cart)
        .mockRejectedValueOnce(new Error("Rate gone"));

      const error = await selectExpressRates(
        testContext(client, { cartId: undefined, token: "jwt" }),
        [
          { fulfillmentId: "f1", rateId: "r1" },
          { fulfillmentId: "f2", rateId: "r2" },
        ],
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(Error);
      expect(cartTokensOf(error)).toEqual({
        type: "set",
        cartId: "cart-9",
        spreeToken: "adopted-token",
      });
    });
  });

  describe("prepareExpressPayment", () => {
    it("writes the email and both full addresses as quick checkout", async () => {
      client.carts.update.mockResolvedValue(cart);
      const ship = { first_name: "Ada", city: "Berlin" } as never;
      const bill = { first_name: "Ada", city: "Paris" } as never;

      await prepareExpressPayment(testContext(client), {
        email: "ada@example.com",
        shipAddress: ship,
        billAddress: bill,
      });

      expect(client.carts.update).toHaveBeenCalledWith(
        "cart-1",
        {
          email: "ada@example.com",
          shipping_address: {
            first_name: "Ada",
            city: "Berlin",
            quick_checkout: true,
          },
          billing_address: {
            first_name: "Ada",
            city: "Paris",
            quick_checkout: true,
          },
        },
        CART_OPTIONS,
      );
    });
  });

  describe("finalizeExpressCheckout", () => {
    it("completes the session, then places the order", async () => {
      const order = { id: "or_1" };
      client.carts.paymentSessions.complete.mockResolvedValue({
        status: "completed",
      });
      client.carts.complete.mockResolvedValue(order);

      const result = await finalizeExpressCheckout(
        testContext(client),
        "cart-1",
        "session-1",
      );

      expect(client.carts.paymentSessions.complete).toHaveBeenCalledWith(
        "cart-1",
        "session-1",
        undefined,
        CART_OPTIONS,
      );
      expect(result).toMatchObject({ success: true, order });
    });

    it("fails when the order is refused", async () => {
      client.carts.paymentSessions.complete.mockResolvedValue({});
      client.carts.complete.mockRejectedValue(new Error("Out of stock"));

      await expect(
        finalizeExpressCheckout(testContext(client), "cart-1", "session-1"),
      ).rejects.toThrow("Out of stock");
    });

    it("keeps a cart adopted for the session when the order is refused", async () => {
      client.carts.list.mockResolvedValue({
        data: [{ id: "cart-9", token: "adopted-token" }],
      });
      client.carts.paymentSessions.complete.mockResolvedValue({});
      client.carts.complete.mockRejectedValue(new Error("Out of stock"));

      const error = await finalizeExpressCheckout(
        testContext(client, { cartId: undefined, token: "jwt" }),
        "cart-9",
        "session-1",
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(Error);
      expect(cartTokensOf(error)).toEqual({
        type: "set",
        cartId: "cart-9",
        spreeToken: "adopted-token",
      });
    });
  });
});
