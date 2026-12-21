// The checkout actions' own work: picking the surface, building the request
// context, writing the cart token changes the package returns, and
// invalidating the checkout and cart caches. The checkout logic itself is
// tested in packages/storefront.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkout, storefrontCart, settleCartTokens } = vi.hoisted(() => ({
  checkout: {
    getCheckoutCart: vi.fn(),
    getCompletedOrder: vi.fn(),
    updateAddresses: vi.fn(),
    updatePoNumber: vi.fn(),
    updateMarket: vi.fn(),
    selectDeliveryRate: vi.fn(),
    getOrderFields: vi.fn(),
    updateOrderFields: vi.fn(),
  },
  storefrontCart: {
    applyCode: vi.fn(),
    removeDiscountCode: vi.fn(),
    removeGiftCard: vi.fn(),
  },
  // Hands back the result without its change, as the real helper does after
  // writing the cookies.
  settleCartTokens: vi.fn(
    async (_surface: string, { tokens: _tokens, ...rest }, _options?: object) =>
      rest,
  ),
}));

vi.mock("@spree/storefront/checkout", () => checkout);
vi.mock("@spree/storefront/cart", () => storefrontCart);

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
  isWholesaleEnabled: vi.fn().mockReturnValue(true),
  // The wholesale cart is cart-w; anything else is DTC.
  getCartId: vi.fn(async (surface: string) =>
    surface === "wholesale" ? "cart-w" : "cart-1",
  ),
}));

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
// A cart other than the wholesale cookie's is confirmed on the DTC channel.
vi.mock("../wholesale", () => ({
  getWholesaleChannel: vi.fn().mockResolvedValue({ id: "ch-wholesale" }),
}));
vi.mock("../cart", () => ({
  getCart: vi.fn(async (id: string) => ({
    id,
    channel_id: id === "cart-w" ? "ch-wholesale" : "ch-dtc",
  })),
}));

import { updateTag } from "next/cache";
import {
  applyCode,
  getCheckoutOrder,
  getCheckoutOrderFields,
  getCompletedOrder,
  removeDiscountCode,
  removeGiftCard,
  selectDeliveryRate,
  updateCartCustomFields,
  updateCartMarket,
  updateCartPoNumber,
  updateOrderAddresses,
} from "@/lib/data/checkout";
import { getCartId } from "@/lib/spree";
import { getCart } from "../cart";
import { getWholesaleChannel } from "../wholesale";

const cart = { id: "cart-1", current_step: "address" };
const remember = { type: "set", cartId: "cart-1", spreeToken: "secret" };

describe("checkout actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("reads", () => {
    it("reads the checkout cart on its surface, writing cookies best-effort", async () => {
      checkout.getCheckoutCart.mockResolvedValue({ cart, tokens: remember });

      const result = await getCheckoutOrder("cart-w");

      expect(checkout.getCheckoutCart).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-w",
      );
      expect(settleCartTokens).toHaveBeenCalledWith(
        "wholesale",
        { cart, tokens: remember },
        { bestEffort: true },
      );
      expect(result).toBe(cart);
    });

    it("reads the completed order on a known surface", async () => {
      const order = { id: "or_1" };
      checkout.getCompletedOrder.mockResolvedValue(order);

      await expect(getCompletedOrder("cart-1", "wholesale")).resolves.toBe(
        order,
      );
      expect(checkout.getCompletedOrder).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-1",
      );
    });

    it("reads the order fields of the cart the page shows", async () => {
      const fields = { definitions: [], values: {}, failed: false };
      checkout.getOrderFields.mockResolvedValue(fields);

      await expect(getCheckoutOrderFields("cart-w")).resolves.toBe(fields);
      expect(checkout.getOrderFields).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-w",
      );
    });

    it("reports order fields it could not read as failed", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      checkout.getOrderFields.mockRejectedValue(new Error("boom"));

      await expect(getCheckoutOrderFields("cart-1")).resolves.toEqual({
        definitions: [],
        values: {},
        failed: true,
      });
    });
  });

  describe("cart writes", () => {
    it.each([
      [
        "updateOrderAddresses",
        () => updateOrderAddresses("cart-1", { email: "a@b.c" }),
        checkout.updateAddresses,
        [{ email: "a@b.c" }],
      ],
      [
        "updateCartPoNumber",
        () => updateCartPoNumber("cart-1", "PO-1"),
        checkout.updatePoNumber,
        ["PO-1"],
      ],
      [
        "updateCartMarket",
        () => updateCartMarket("cart-1", { currency: "EUR", locale: "de" }),
        checkout.updateMarket,
        [{ currency: "EUR", locale: "de" }],
      ],
      [
        "selectDeliveryRate",
        () => selectDeliveryRate("cart-1", "ship-1", "rate-1"),
        checkout.selectDeliveryRate,
        ["ship-1", "rate-1"],
      ],
    ] as const)(
      "%s writes the token change and invalidates checkout",
      async (_name, action, write, args) => {
        write.mockResolvedValue({ cart, tokens: remember });

        const result = await action();

        expect(write).toHaveBeenCalledWith(
          { surface: "dtc" },
          "cart-1",
          ...args,
        );
        expect(settleCartTokens).toHaveBeenCalledWith("dtc", {
          cart,
          tokens: remember,
        });
        expect(updateTag).toHaveBeenCalledWith("checkout");
        expect(result).toEqual({ success: true, cart });
      },
    );

    it("writes a wholesale cart through wholesale when its cookie is gone", async () => {
      vi.mocked(getCartId).mockResolvedValueOnce(undefined);
      checkout.updatePoNumber.mockResolvedValue({ cart });

      await updateCartPoNumber("cart-w", "PO-1");

      expect(checkout.updatePoNumber).toHaveBeenCalledWith(
        { surface: "wholesale" },
        "cart-w",
        "PO-1",
      );
      expect(updateTag).toHaveBeenCalledWith("checkout-wholesale");
    });

    it("confirms the channel with the storefront's credentials", async () => {
      vi.mocked(getCartId).mockResolvedValueOnce(undefined);
      checkout.updatePoNumber.mockResolvedValue({ cart });

      await updateCartPoNumber("cart-w", "PO-1");

      expect(getCart).toHaveBeenCalledWith("cart-w", "dtc");
    });

    it("writes through the cookie's surface when the channel can't be confirmed", async () => {
      vi.mocked(getWholesaleChannel).mockResolvedValueOnce(null as never);
      checkout.updatePoNumber.mockResolvedValue({ cart });

      const result = await updateCartPoNumber("cart-1", "PO-1");

      expect(checkout.updatePoNumber).toHaveBeenCalledWith(
        { surface: "dtc" },
        "cart-1",
        "PO-1",
      );
      expect(result).toEqual({ success: true, cart });
    });

    it("returns a write's error with the action's fallback message", async () => {
      checkout.updateAddresses.mockRejectedValueOnce(
        new Error("Invalid address"),
      );
      expect(await updateOrderAddresses("cart-1", {})).toEqual({
        success: false,
        error: "Invalid address",
      });

      checkout.updatePoNumber.mockRejectedValueOnce("unexpected");
      expect(await updateCartPoNumber("cart-1", "PO-1")).toEqual({
        success: false,
        error: "Failed to save the purchase order number",
      });
      expect(updateTag).not.toHaveBeenCalled();
    });

    it("invalidates the wholesale checkout for a wholesale cart", async () => {
      checkout.selectDeliveryRate.mockResolvedValue({ cart });

      await selectDeliveryRate("cart-w", "ship-1", "rate-1");

      expect(updateTag).toHaveBeenCalledWith("checkout-wholesale");
    });
  });

  describe("updateCartCustomFields", () => {
    it("invalidates checkout only when the values were saved", async () => {
      checkout.updateOrderFields.mockResolvedValueOnce({
        success: true,
        cart,
        tokens: remember,
      });
      expect(await updateCartCustomFields("cart-1", [])).toEqual({
        success: true,
        cart,
      });
      expect(checkout.updateOrderFields).toHaveBeenCalledWith(
        { surface: "dtc" },
        "cart-1",
        [],
      );
      expect(updateTag).toHaveBeenCalledWith("checkout");

      vi.mocked(updateTag).mockClear();
      const refused = {
        success: false,
        error: "Validation failed",
        fieldErrors: { "checkout.gift_message": ["Too long"] },
        fieldsChanged: false,
      };
      checkout.updateOrderFields.mockResolvedValueOnce(refused);
      expect(await updateCartCustomFields("cart-1", [])).toEqual(refused);
      expect(updateTag).not.toHaveBeenCalled();
    });
  });

  describe("codes", () => {
    it("invalidates checkout and cart after a code applies", async () => {
      storefrontCart.applyCode.mockResolvedValue({
        success: true,
        cart,
        type: "discount",
        tokens: remember,
      });

      const result = await applyCode("cart-1", "SAVE10");

      // The code goes to the cart the checkout shows.
      expect(storefrontCart.applyCode).toHaveBeenCalledWith(
        { surface: "dtc" },
        "SAVE10",
        { cartId: "cart-1" },
      );
      expect(updateTag).toHaveBeenCalledWith("checkout");
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(result).toEqual({ success: true, cart, type: "discount" });
    });

    it("leaves the cache alone when the code is refused", async () => {
      storefrontCart.applyCode.mockResolvedValue({
        success: false,
        error: "Coupon not found",
      });

      const result = await applyCode("cart-1", "INVALID");

      expect(updateTag).not.toHaveBeenCalled();
      expect(result).toEqual({ success: false, error: "Coupon not found" });
    });

    it("removes a discount code and a gift card", async () => {
      storefrontCart.removeDiscountCode.mockResolvedValue({ cart });
      storefrontCart.removeGiftCard.mockRejectedValue(
        new Error("Gift card not found"),
      );

      expect(await removeDiscountCode("cart-1", "SAVE10")).toEqual({
        success: true,
        cart,
      });
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(await removeGiftCard("cart-1", "gc_1")).toEqual({
        success: false,
        error: "Gift card not found",
      });
    });
  });
});
