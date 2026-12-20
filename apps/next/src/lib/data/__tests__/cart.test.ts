// The cart actions' own work: building the request context, writing the cart
// token changes the package returns, and invalidating the cart cache. The
// cart logic itself is tested in packages/storefront.
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  context,
  storefrontCart,
  settleCartTokens,
  persistCartTokens,
  clearCartCookies,
} = vi.hoisted(() => ({
  context: { surface: "dtc", cartId: "cart-1" },
  storefrontCart: {
    getCart: vi.fn(),
    getOrCreateCart: vi.fn(),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    associateCart: vi.fn(),
  },
  // Records the change and hands back the result without it, as the real
  // helper does after writing the cookies.
  settleCartTokens: vi.fn(
    async (_surface: string, { tokens: _tokens, ...rest }) => rest,
  ),
  persistCartTokens: vi.fn(),
  clearCartCookies: vi.fn(),
}));

vi.mock("@spree/storefront/cart", () => storefrontCart);

vi.mock("@/lib/spree", async () => {
  const { cartTokensOf } = await import("@spree/storefront/context");
  return {
    // Writes the change a failed call carries, as the real helper does.
    settleCartCall: async (surface: string, call: Promise<object>) => {
      let result: object;
      try {
        result = await call;
      } catch (error) {
        await persistCartTokens(surface, cartTokensOf(error));
        throw error;
      }
      return settleCartTokens(surface, result);
    },
    cacheTagSuffix: (surface: string) =>
      surface === "wholesale" ? "-wholesale" : "",
    DEFAULT_SURFACE: "dtc",
    getStorefrontContext: vi.fn(async (surface: string) => ({
      ...context,
      surface,
    })),
    settleCartTokens,
    persistCartTokens,
    clearCartCookies,
  };
});

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { attachCartTokens } from "@spree/storefront/context";
import { updateTag } from "next/cache";
import {
  addToCart,
  associateCartWithUser,
  clearCart,
  getCart,
  getOrCreateCart,
  removeCartItem,
  updateCartItem,
} from "@/lib/data/cart";
import { getStorefrontContext } from "@/lib/spree";

const cart = { id: "cart-1", token: "order-token-123" };
const remember = { type: "set" as const, cartId: "cart-1", spreeToken: "t" };

describe("cart actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCart", () => {
    it("reads the cart and writes its token change where it can", async () => {
      storefrontCart.getCart.mockResolvedValue({ cart, tokens: remember });

      const result = await getCart();

      expect(storefrontCart.getCart).toHaveBeenCalledWith(
        expect.objectContaining({ surface: "dtc" }),
        { cartId: undefined },
      );
      // Best-effort: getCart also runs in Server Components.
      expect(settleCartTokens).toHaveBeenCalledWith(
        "dtc",
        { cart, tokens: remember },
        { bestEffort: true },
      );
      expect(result).toBe(cart);
    });

    it("reads an explicit cart on the given surface", async () => {
      storefrontCart.getCart.mockResolvedValue({ cart: null });

      const result = await getCart("cart-9", "wholesale");

      expect(getStorefrontContext).toHaveBeenCalledWith("wholesale");
      expect(storefrontCart.getCart).toHaveBeenCalledWith(
        expect.objectContaining({ surface: "wholesale" }),
        { cartId: "cart-9" },
      );
      expect(result).toBeNull();
    });
  });

  describe("getOrCreateCart", () => {
    it("invalidates the cart only when it created one", async () => {
      storefrontCart.getOrCreateCart.mockResolvedValueOnce({
        cart,
        created: false,
      });
      await getOrCreateCart();
      expect(updateTag).not.toHaveBeenCalled();

      storefrontCart.getOrCreateCart.mockResolvedValueOnce({
        cart,
        tokens: remember,
        created: true,
      });
      const result = await getOrCreateCart(undefined, "wholesale");
      expect(settleCartTokens).toHaveBeenLastCalledWith("wholesale", {
        cart,
        tokens: remember,
        created: true,
      });
      expect(updateTag).toHaveBeenCalledWith("cart-wholesale");
      expect(result).toBe(cart);
    });
  });

  describe("addToCart", () => {
    it("writes the new cart's tokens and invalidates the cart", async () => {
      storefrontCart.addItem.mockResolvedValue({ cart, tokens: remember });

      const result = await addToCart("variant-1", 2);

      expect(storefrontCart.addItem).toHaveBeenCalledWith(
        expect.objectContaining({ cartId: "cart-1" }),
        "variant-1",
        2,
        undefined,
      );
      expect(settleCartTokens).toHaveBeenCalledWith("dtc", {
        cart,
        tokens: remember,
      });
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(result).toEqual({ success: true, cart });
    });

    it("returns the error and leaves the cache alone", async () => {
      storefrontCart.addItem.mockRejectedValue(new Error("Variant not found"));

      const result = await addToCart("bad-variant", 1);

      expect(result).toEqual({ success: false, error: "Variant not found" });
      expect(updateTag).not.toHaveBeenCalled();
    });

    it("remembers a cart created on the way when the item is refused", async () => {
      storefrontCart.addItem.mockRejectedValue(
        attachCartTokens(new Error("Out of stock"), remember),
      );

      const result = await addToCart("variant-1", 1);

      expect(persistCartTokens).toHaveBeenCalledWith("dtc", remember);
      expect(result).toEqual({ success: false, error: "Out of stock" });
    });

    it("returns the fallback message for a non-Error", async () => {
      storefrontCart.addItem.mockRejectedValue("unexpected");

      const result = await addToCart("variant-1", 1);

      expect(result).toEqual({
        success: false,
        error: "Failed to add item to cart",
      });
    });
  });

  describe("updateCartItem and removeCartItem", () => {
    it("update invalidates the cart", async () => {
      storefrontCart.updateItem.mockResolvedValue({ cart });

      const result = await updateCartItem("li-1", 3);

      expect(storefrontCart.updateItem).toHaveBeenCalledWith(
        expect.anything(),
        "li-1",
        3,
      );
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(result).toEqual({ success: true, cart });
    });

    it("remembers an adopted cart when the update is refused", async () => {
      const remember = {
        type: "set" as const,
        cartId: "cart-7",
        spreeToken: "t7",
      };
      storefrontCart.updateItem.mockRejectedValue(
        attachCartTokens(new Error("Out of stock"), remember),
      );

      const result = await updateCartItem("li-1", 99);

      expect(persistCartTokens).toHaveBeenCalledWith("dtc", remember);
      expect(result).toEqual({ success: false, error: "Out of stock" });
    });

    it("remove returns the error on failure", async () => {
      storefrontCart.removeItem.mockRejectedValue(new Error("Item not found"));

      const result = await removeCartItem("li-999");

      expect(result).toEqual({ success: false, error: "Item not found" });
    });
  });

  describe("clearCart", () => {
    it("clears the surface's cart cookies and invalidates its cart", async () => {
      const result = await clearCart("wholesale");

      expect(clearCartCookies).toHaveBeenCalledWith("wholesale");
      expect(updateTag).toHaveBeenCalledWith("cart-wholesale");
      expect(result).toEqual({ success: true });
    });
  });

  describe("associateCartWithUser", () => {
    it("invalidates the cart when there was one to attach", async () => {
      storefrontCart.associateCart.mockResolvedValue({
        attempted: true,
        tokens: { type: "clear" },
      });

      const result = await associateCartWithUser();

      expect(settleCartTokens).toHaveBeenCalledWith("dtc", {
        attempted: true,
        tokens: { type: "clear" },
      });
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(result).toEqual({ success: true });
    });

    it("leaves the cache alone when there was nothing to attach", async () => {
      storefrontCart.associateCart.mockResolvedValue({ attempted: false });

      await associateCartWithUser();

      expect(updateTag).not.toHaveBeenCalled();
    });
  });
});
