import { attachCartTokens } from "@spree/storefront/context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookies = vi.hoisted(() => ({
  getCartId: vi.fn(),
  getCartToken: vi.fn(),
  getAccessToken: vi.fn(),
  setCartCookies: vi.fn(),
  clearCartCookies: vi.fn(),
  isPoisonedDtcCartId: vi.fn(),
}));

vi.mock("../cookies", () => cookies);
vi.mock("../config", () => ({
  getClientForSurface: (surface: string) => ({ name: `${surface}-client` }),
}));
vi.mock("../locale", () => ({
  getLocaleOptions: vi.fn().mockResolvedValue({ locale: "de", country: "DE" }),
}));
vi.mock("../buyer-ip", () => ({
  getBuyerIpOptions: vi.fn().mockResolvedValue({ buyerIp: "203.0.113.7" }),
}));

import {
  getStorefrontContext,
  persistCartTokens,
  settleCartCall,
  settleCartTokens,
} from "../context";

describe("storefront context", () => {
  beforeEach(() => {
    for (const mock of Object.values(cookies)) mock.mockReset();
    cookies.getCartId.mockResolvedValue("cart-1");
    cookies.getCartToken.mockResolvedValue("order-token-123");
    cookies.getAccessToken.mockResolvedValue("jwt");
    cookies.isPoisonedDtcCartId.mockResolvedValue(false);
  });

  describe("getStorefrontContext", () => {
    it("reads the surface's cart, the customer and the locale", async () => {
      const context = await getStorefrontContext("wholesale");

      expect(cookies.getCartId).toHaveBeenCalledWith("wholesale");
      expect(cookies.getCartToken).toHaveBeenCalledWith("wholesale");
      expect(context).toMatchObject({
        client: { name: "wholesale-client" },
        surface: "wholesale",
        locale: "de",
        country: "DE",
        cartId: "cart-1",
        spreeToken: "order-token-123",
        token: "jwt",
        buyerIp: "203.0.113.7",
      });
      expect(context.rethrow).toBeTypeOf("function");
    });

    it("leaves out and drops a DTC cookie poisoned with the wholesale cart", async () => {
      cookies.isPoisonedDtcCartId.mockResolvedValue(true);

      const context = await getStorefrontContext("dtc");

      expect(context.cartId).toBeUndefined();
      expect(cookies.clearCartCookies).toHaveBeenCalledWith("dtc");
    });

    it("still builds the context where cookies can't be written", async () => {
      cookies.isPoisonedDtcCartId.mockResolvedValue(true);
      cookies.clearCartCookies.mockRejectedValue(new Error("read-only"));

      await expect(getStorefrontContext("dtc")).resolves.toMatchObject({
        cartId: undefined,
      });
    });
  });

  describe("persistCartTokens", () => {
    it("remembers a cart in the surface's cookies", async () => {
      await persistCartTokens("wholesale", {
        type: "set",
        cartId: "cart-2",
        spreeToken: "t2",
      });

      expect(cookies.setCartCookies).toHaveBeenCalledWith(
        "cart-2",
        "t2",
        "wholesale",
      );
    });

    it("forgets the surface's cart", async () => {
      await persistCartTokens("dtc", { type: "clear" });

      expect(cookies.clearCartCookies).toHaveBeenCalledWith("dtc");
    });

    it("does nothing without a change", async () => {
      await persistCartTokens("dtc", undefined);

      expect(cookies.setCartCookies).not.toHaveBeenCalled();
      expect(cookies.clearCartCookies).not.toHaveBeenCalled();
    });

    it("fails a write unless it is best-effort", async () => {
      cookies.clearCartCookies.mockRejectedValue(new Error("read-only"));

      await expect(persistCartTokens("dtc", { type: "clear" })).rejects.toThrow(
        "read-only",
      );
      await expect(
        persistCartTokens("dtc", { type: "clear" }, { bestEffort: true }),
      ).resolves.toBeUndefined();
    });
  });

  describe("settleCartTokens", () => {
    it("writes the change and never returns the token", async () => {
      const result = await settleCartTokens("dtc", {
        cart: { id: "cart-2" },
        tokens: { type: "set", cartId: "cart-2", spreeToken: "secret" },
      });

      expect(cookies.setCartCookies).toHaveBeenCalledWith(
        "cart-2",
        "secret",
        "dtc",
      );
      expect(result).toEqual({ cart: { id: "cart-2" } });
    });

    it("blanks the guest token on the cart it returns", async () => {
      const result = await settleCartTokens("dtc", {
        cart: { id: "cart-2", token: "secret" },
        tokens: undefined,
      });

      expect(result).toEqual({ cart: { id: "cart-2", token: "" } });
    });

    it("passes a missing cart through", async () => {
      await expect(
        settleCartTokens("dtc", { cart: null, tokens: undefined }),
      ).resolves.toEqual({
        cart: null,
      });
    });
  });

  describe("settleCartCall", () => {
    it("writes the change a failed call carries, then rethrows", async () => {
      const refused = attachCartTokens(new Error("Out of stock"), {
        type: "set",
        cartId: "cart-7",
        spreeToken: "t7",
      });

      await expect(settleCartCall("dtc", Promise.reject(refused))).rejects.toBe(
        refused,
      );
      expect(cookies.setCartCookies).toHaveBeenCalledWith(
        "cart-7",
        "t7",
        "dtc",
      );
    });

    it("settles a successful call", async () => {
      await expect(
        settleCartCall(
          "dtc",
          Promise.resolve({ cart: { id: "cart-2" }, tokens: undefined }),
        ),
      ).resolves.toEqual({ cart: { id: "cart-2" } });
    });
  });
});
