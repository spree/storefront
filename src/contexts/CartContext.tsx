"use client";

import type { Cart, GiftCardRecipientParams, LineItem } from "@spree/sdk";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  addToCart as addToCartAction,
  lookUpCart,
  removeCartItem as removeCartItemAction,
  updateCartItem as updateCartItemAction,
} from "@/lib/data/cart";
import type { Surface } from "@/lib/spree/surface";
import { whileUsingCart } from "@/lib/utils/cart-lock";

interface CartContextType {
  cart: Cart | null;
  loading: boolean;
  updating: boolean;
  itemCount: number;
  isOpen: boolean;
  openCart: () => void;
  /** Closes the cart drawer, confirming an added item the drawer never showed. */
  closeCart: () => void;
  /** Tells that the open drawer is on screen, with the cart as it is now. */
  markCartShown: () => void;
  /** Resolves whether the item was added; a failure has already shown its error. */
  addItem: (
    variantId: string,
    quantity?: number,
    recipient?: GiftCardRecipientParams,
  ) => Promise<boolean>;
  updateItem: (lineItemId: string, quantity: number) => Promise<void>;
  removeItem: (lineItemId: string) => Promise<void>;
  /**
   * Resolves the cart this browser holds now, which another tab may have
   * changed. When it could not be read, the cart shown stays.
   */
  refreshCart: () => Promise<CartLookup>;
}

type CartLookup =
  | { success: true; cart: Cart | null }
  | { success: false; error: string };

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({
  children,
  surface = "dtc",
}: {
  children: ReactNode;
  /** Which surface's cart this provider manages. Defaults to the DTC cart. */
  surface?: Surface;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("cart");

  const openCart = useCallback(() => setIsOpen(true), []);
  // The drawer is what confirms an added item, and its code may arrive late or
  // not at all. Set from the add until the drawer shows it.
  const hasUnshownItemRef = useRef(false);
  const markCartShown = useCallback(() => {
    hasUnshownItemRef.current = false;
  }, []);
  const closeCart = useCallback(() => {
    setIsOpen(false);
    if (hasUnshownItemRef.current) {
      hasUnshownItemRef.current = false;
      toast.success(t("addedToCart"));
    }
  }, [t]);

  const refreshCart = useCallback(async () => {
    const lookup = await whileUsingCart(() => lookUpCart(surface)).catch(
      (): CartLookup => ({ success: false, error: "" }),
    );
    if (lookup.success) setCart(lookup.cart);
    setLoading(false);
    return lookup;
  }, [surface]);

  const mutateCart = useCallback(
    async (
      action: () => Promise<{
        success: boolean;
        cart?: Cart | null;
        error?: string;
      }>,
      fallbackMessage: string,
      onSuccess?: () => void,
    ) => {
      setUpdating(true);
      try {
        const result = await whileUsingCart(action);
        if (result.success) {
          setCart(result.cart ?? null);
          onSuccess?.();
          router.refresh();
          return true;
        }
        toast.error(result.error || fallbackMessage);
        return false;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : fallbackMessage);
        return false;
      } finally {
        setUpdating(false);
      }
    },
    [router],
  );

  const addItem = useCallback(
    async (
      variantId: string,
      quantity = 1,
      recipient?: GiftCardRecipientParams,
    ) =>
      mutateCart(
        () => addToCartAction(variantId, quantity, surface, recipient),
        t("failedToAddItem"),
        () => {
          hasUnshownItemRef.current = true;
          setIsOpen(true);
        },
      ),
    [mutateCart, t, surface],
  );

  const updateItem = useCallback(
    async (lineItemId: string, quantity: number) => {
      await mutateCart(
        () => updateCartItemAction(lineItemId, quantity, surface),
        t("failedToUpdateItem"),
      );
    },
    [mutateCart, t, surface],
  );

  const removeItem = useCallback(
    async (lineItemId: string) => {
      await mutateCart(
        () => removeCartItemAction(lineItemId, surface),
        t("failedToRemoveItem"),
      );
    },
    [mutateCart, t, surface],
  );

  // Re-fetch cart on navigation (e.g., after checkout completes, the stale
  // cart token will be cleared by lookUpCart and the cart state will update).
  // On the order-placed page, skip refreshCart to avoid a race condition:
  // lookUpCart() clears the cart token cookie on a 404 (completed order
  // is no longer a cart), which removes the only auth token guest users
  // have before getCheckoutOrder() can use it.
  useEffect(() => {
    if (pathname.includes("/order-placed/")) {
      setCart(null);
      setLoading(false);
      return;
    }
    refreshCart();
  }, [refreshCart, pathname]);

  const itemCount = useMemo<number>(
    () =>
      cart?.items?.reduce(
        (sum: number, item: LineItem) => sum + item.quantity,
        0,
      ) ?? 0,
    [cart],
  );

  const value = useMemo<CartContextType>(
    () => ({
      cart,
      loading,
      updating,
      itemCount,
      isOpen,
      openCart,
      closeCart,
      markCartShown,
      addItem,
      updateItem,
      removeItem,
      refreshCart,
    }),
    [
      cart,
      loading,
      updating,
      itemCount,
      isOpen,
      openCart,
      closeCart,
      markCartShown,
      addItem,
      updateItem,
      removeItem,
      refreshCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
