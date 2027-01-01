import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/cart", () => ({
  lookUpCart: vi.fn(),
  addToCart: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
}));

vi.mock("@/lib/data/buying-for", () => ({
  setCartCompany: vi.fn(),
  chooseCompany: vi.fn(),
}));
vi.mock("@/lib/data/cart-items", () => ({ addItemsToCart: vi.fn() }));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("next-intl", () => {
  // The same function on every render, as next-intl gives.
  const translate = (key: string) => key;
  return { useTranslations: () => translate };
});

import { toast } from "sonner";
import { CartProvider, useCart } from "@/contexts/CartContext";
import { chooseCompany, setCartCompany } from "@/lib/data/buying-for";
import {
  addToCart,
  lookUpCart,
  removeCartItem,
  updateCartItem,
} from "@/lib/data/cart";
import { addItemsToCart } from "@/lib/data/cart-items";

const mockLookUpCart = vi.mocked(lookUpCart);
const mockAddToCart = vi.mocked(addToCart);
const mockUpdateCartItem = vi.mocked(updateCartItem);
const mockRemoveCartItem = vi.mocked(removeCartItem);
const mockToastError = vi.mocked(toast.error);

const mockCart = {
  id: "cart-1",
  items: [
    { id: "li-1", quantity: 2, name: "Shirt" },
    { id: "li-2", quantity: 1, name: "Pants" },
  ],
} as never;

const updatedCart = {
  id: "cart-1",
  items: [
    { id: "li-1", quantity: 2, name: "Shirt" },
    { id: "li-2", quantity: 1, name: "Pants" },
    { id: "li-3", quantity: 1, name: "Hat" },
  ],
} as never;

function wrapper({ children }: { children: ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}

describe("CartContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLookUpCart.mockResolvedValue({
      success: true,
      cart: mockCart,
      quantityRules: {},
    });
  });

  it("throws when used outside CartProvider", () => {
    expect(() => {
      renderHook(() => useCart());
    }).toThrow("useCart must be used within a CartProvider");
  });

  it("loads cart on mount", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(mockLookUpCart).toHaveBeenCalledOnce();
    expect(result.current.cart).toBe(mockCart);
  });

  it("computes itemCount from cart items", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.itemCount).toBe(3); // 2 + 1
  });

  it("has no cart when the initial load fails", async () => {
    mockLookUpCart.mockRejectedValue(new Error("Network error"));

    const { result } = renderHook(() => useCart(), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.cart).toBeNull();
    expect(result.current.itemCount).toBe(0);
  });

  it("tells an absent cart from one that could not be read", async () => {
    mockLookUpCart.mockResolvedValue({ success: false, error: "Outage" });
    const { result } = renderHook(() => useCart(), { wrapper });
    expect(result.current.cartKnown).toBe(false);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.cartKnown).toBe(false);

    mockLookUpCart.mockResolvedValue({
      success: true,
      cart: null,
      quantityRules: {},
    });
    await act(async () => {
      await result.current.refreshCart();
    });
    expect(result.current.cart).toBeNull();
    expect(result.current.cartKnown).toBe(true);
  });

  it("keeps the cart shown when a refresh cannot read it", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    await waitFor(() => expect(result.current.cart).toBe(mockCart));

    mockLookUpCart.mockResolvedValue({ success: false, error: "Outage" });
    await act(async () => {
      expect(await result.current.refreshCart()).toMatchObject({
        success: false,
      });
    });

    expect(result.current.cart).toBe(mockCart);
  });

  it("shows the newer cart it was given when a refresh cannot read it", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    await waitFor(() => expect(result.current.cart).toBe(mockCart));
    mockLookUpCart.mockResolvedValue({ success: false, error: "Outage" });

    await act(async () => {
      await result.current.refreshCart({ id: "cart-2" } as never);
    });
    expect(result.current.cart).toBe(mockCart);

    const newer = { id: "cart-1", items: [] } as never;
    await act(async () => {
      await result.current.refreshCart(newer);
    });
    expect(result.current.cart).toBe(newer);
  });

  it("keeps a change made while a refresh that fails is running", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    await waitFor(() => expect(result.current.cart).toBe(mockCart));
    let fail = () => {};
    mockLookUpCart.mockReturnValue(
      new Promise((resolve) => {
        fail = () => resolve({ success: false, error: "Outage" });
      }),
    );
    const changed = { id: "cart-1", items: [] } as never;
    mockRemoveCartItem.mockResolvedValue({
      success: true,
      cart: changed,
    } as never);

    let refresh: Promise<unknown> = Promise.resolve();
    act(() => {
      refresh = result.current.refreshCart({ id: "cart-1" } as never);
    });
    await act(async () => {
      await result.current.removeItem("li-1");
    });
    await act(async () => {
      fail();
      await refresh;
    });

    expect(result.current.cart).toBe(changed);
  });

  describe("addItem", () => {
    it("updates cart and opens drawer on success", async () => {
      mockAddToCart.mockResolvedValue({
        success: true as const,
        cart: updatedCart,
        quantityRules: {},
      });

      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.addItem("variant-1", 2);
      });

      expect(mockAddToCart).toHaveBeenCalledWith("variant-1", 2, undefined);
      expect(result.current.cart).toBe(updatedCart);
      expect(result.current.isOpen).toBe(true);
      expect(result.current.updating).toBe(false);
    });

    it("shows error toast and does not update cart on failure", async () => {
      mockAddToCart.mockResolvedValue({
        success: false as const,
        error: "Out of stock",
      });

      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.addItem("variant-1");
      });

      expect(result.current.cart).toBe(mockCart); // unchanged
      expect(mockToastError).toHaveBeenCalledWith("Out of stock");
    });

    it("reads the cart again after a refused add", async () => {
      const { result } = renderHook(() => useCart(), { wrapper });
      await waitFor(() => expect(result.current.cart).toBe(mockCart));
      const cartFromOtherTab = { id: "cart-1", items: [] } as never;
      mockLookUpCart.mockResolvedValue({
        success: true,
        cart: cartFromOtherTab,
        quantityRules: {},
      });
      mockAddToCart.mockResolvedValue({ success: false, error: "Try 74." });

      await act(async () => {
        expect(await result.current.addItem("variant-1", 50)).toBe(false);
      });

      expect(result.current.cart).toBe(cartFromOtherTab);
    });

    it("shows fallback toast when server error message is empty", async () => {
      mockAddToCart.mockResolvedValue({
        success: false as const,
        error: "",
      });

      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.addItem("variant-1");
      });

      expect(mockToastError).toHaveBeenCalledWith("failedToAddItem");
    });
  });

  describe("addItems", () => {
    it("lets no other tab change the cart in between", async () => {
      const request = vi.fn(
        (_name: string, _options: object, run: () => unknown) => run(),
      );
      vi.stubGlobal("navigator", { locks: { request } });
      try {
        vi.mocked(addItemsToCart).mockResolvedValue({
          success: false,
          error: "Outage",
        });
        const { result } = renderHook(() => useCart(), { wrapper });
        await waitFor(() => expect(result.current.loading).toBe(false));
        request.mockClear();
        await act(async () => {
          await result.current.addItems([]);
        });
        expect(request.mock.calls[0][1]).toEqual({ mode: "exclusive" });
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it.each([
      [
        "an item got no answer",
        {
          success: true as const,
          cart: mockCart,
          quantityRules: {},
          refused: [{ variantId: "variant-3", reason: "failed" as const }],
        },
      ],
      ["nothing could be sent", { success: false as const, error: "Outage" }],
    ])("reads the cart again when %s", async (_name, answer) => {
      vi.mocked(addItemsToCart).mockResolvedValue(answer);
      const { result } = renderHook(() => useCart(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));
      mockLookUpCart.mockResolvedValue({
        success: true,
        cart: updatedCart,
        quantityRules: {},
      });

      await act(async () => {
        await result.current.addItems([
          { variantId: "variant-3", quantity: 1 },
        ]);
      });

      expect(result.current.cart).toBe(updatedCart);
      expect(result.current.isOpen).toBe(false);
    });
  });

  describe("updateItem", () => {
    it("updates cart on success", async () => {
      mockUpdateCartItem.mockResolvedValue({
        success: true as const,
        cart: updatedCart,
        quantityRules: {},
      });

      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        expect(await result.current.updateItem("li-1", 5)).toBe(true);
      });

      expect(mockUpdateCartItem).toHaveBeenCalledWith("li-1", 5);
      expect(result.current.cart).toBe(updatedCart);
      expect(result.current.updating).toBe(false);
    });
  });

  describe("removeItem", () => {
    it("updates cart on success", async () => {
      const cartAfterRemoval = {
        id: "cart-1",
        items: [{ id: "li-2", quantity: 1, name: "Pants" }],
      } as never;

      mockRemoveCartItem.mockResolvedValue({
        success: true as const,
        cart: cartAfterRemoval,
        quantityRules: {},
      });

      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        await result.current.removeItem("li-1");
      });

      expect(mockRemoveCartItem).toHaveBeenCalledWith("li-1");
      expect(result.current.cart).toBe(cartAfterRemoval);
      expect(result.current.itemCount).toBe(1);
    });
  });

  describe("openCart / closeCart", () => {
    it("toggles isOpen", async () => {
      const { result } = renderHook(() => useCart(), { wrapper });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.isOpen).toBe(false);

      act(() => {
        result.current.openCart();
      });
      expect(result.current.isOpen).toBe(true);

      act(() => {
        result.current.closeCart();
      });
      expect(result.current.isOpen).toBe(false);
    });

    it("confirms an added item when the drawer closes before showing it", async () => {
      mockAddToCart.mockResolvedValue({
        success: true,
        cart: updatedCart,
        quantityRules: {},
      });
      const { result } = renderHook(() => useCart(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => {
        await result.current.addItem("var-3");
      });
      expect(toast.success).not.toHaveBeenCalled();

      act(() => result.current.closeCart());
      act(() => result.current.closeCart());

      expect(toast.success).toHaveBeenCalledExactlyOnceWith("addedToCart");
    });

    it("says nothing more once the drawer has shown the added item", async () => {
      mockAddToCart.mockResolvedValue({
        success: true,
        cart: updatedCart,
        quantityRules: {},
      });
      const { result } = renderHook(() => useCart(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));
      await act(async () => {
        await result.current.addItem("var-3");
      });

      act(() => result.current.markCartShown());
      act(() => result.current.closeCart());

      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  it("says why Spree left a quantity as it was", async () => {
    const { result } = renderHook(() => useCart(), { wrapper });
    await waitFor(() => expect(result.current.cart).toBe(mockCart));
    mockUpdateCartItem.mockResolvedValue({
      success: true,
      cart: {
        id: "cart-1",
        items: [],
        warnings: [
          { code: "discount_code_removed", message: "Code removed" },
          {
            code: "quantity_rule_violated",
            message: "Shirt cannot be ordered in that quantity. Try 48.",
            item_index: 0,
          },
        ],
      } as never,
      quantityRules: { "variant-1": { minimum: 48, multiple: 24 } },
    });

    await act(async () => {
      expect(await result.current.updateItem("li-1", 3)).toBe(false);
    });

    expect(mockToastError).toHaveBeenCalledExactlyOnceWith(
      "Shirt cannot be ordered in that quantity. Try 48.",
    );
    expect(result.current.quantityRules).toEqual({
      "variant-1": { minimum: 48, multiple: 24 },
    });
  });

  describe("buyFor", () => {
    it("lets no other tab read the cart in between", async () => {
      const request = vi.fn(
        (_name: string, _options: object, run: () => unknown) => run(),
      );
      vi.stubGlobal("navigator", { locks: { request } });
      try {
        const { result } = renderHook(() => useCart(), { wrapper });
        await waitFor(() => expect(result.current.cartKnown).toBe(true));
        request.mockClear();
        await act(async () => {
          await result.current.buyFor("comp_1");
        });
        expect(request.mock.calls[0][1]).toEqual({ mode: "exclusive" });
      } finally {
        vi.unstubAllGlobals();
      }
    });

    const loaded = async () => {
      const { result } = renderHook(() => useCart(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));
      return result;
    };

    it("shows the cart as priced for the company", async () => {
      vi.mocked(setCartCompany).mockResolvedValue({
        success: true,
        cart: updatedCart,
        quantityRules: { "variant-1": { minimum: 48, multiple: 24 } },
      });
      const result = await loaded();

      await act(async () => {
        expect(await result.current.buyFor("comp_1")).toBe(true);
      });

      expect(setCartCompany).toHaveBeenCalledWith("cart-1", "comp_1");
      expect(result.current.quantityRules).toEqual({
        "variant-1": { minimum: 48, multiple: 24 },
      });
      expect(result.current.cart).toBe(updatedCart);
    });

    it("names the items the company has no price for", async () => {
      vi.mocked(setCartCompany).mockResolvedValue({
        success: true,
        cart: {
          ...(updatedCart as object),
          warnings: [
            { code: "line_item_removed", message: "Mug is not available" },
          ],
        } as never,
        quantityRules: {},
      });
      const result = await loaded();

      await act(async () => {
        await result.current.buyFor("comp_1");
      });

      expect(mockToastError).toHaveBeenCalledWith("Mug is not available");
    });

    it("keeps the cart and explains a company that is out of reach", async () => {
      vi.mocked(setCartCompany).mockResolvedValue({
        success: false,
        unavailable: true,
        error: "Company is invalid",
      });
      const result = await loaded();

      await act(async () => {
        expect(await result.current.buyFor("comp_1")).toBe(false);
      });

      expect(mockToastError).toHaveBeenCalledWith("unavailable");
      expect(result.current.cart).toBe(mockCart);
    });

    it("remembers the choice for the next cart when there is none", async () => {
      mockLookUpCart.mockResolvedValue({
        success: true,
        cart: null,
        quantityRules: {},
        nextCompanyId: "comp_1",
      });
      vi.mocked(chooseCompany).mockResolvedValue({ success: true, cart: null });
      const result = await loaded();
      expect(result.current.buyingCompanyId).toBe("comp_1");

      await act(async () => {
        expect(await result.current.buyFor("comp_2")).toBe(true);
      });

      expect(setCartCompany).not.toHaveBeenCalled();
      expect(result.current.buyingCompanyId).toBe("comp_2");
    });

    it("changes nothing while the cart could not be read", async () => {
      mockLookUpCart.mockResolvedValue({ success: false, error: "down" });
      const result = await loaded();
      await act(async () => {
        expect(await result.current.buyFor("comp_2")).toBe(false);
      });
      expect(chooseCompany).not.toHaveBeenCalled();
    });

    it("says once that a company was dropped", async () => {
      mockLookUpCart.mockResolvedValueOnce({
        success: true,
        cart: mockCart,
        quantityRules: {},
        companyRefused: true,
      });
      await loaded();
      expect(mockToastError).toHaveBeenCalledExactlyOnceWith("dropped");
    });
  });
});
