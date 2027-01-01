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
import { removedItemMessages } from "@/lib/checkout";
import { isBuyingRefusal } from "@/lib/companies";
import { chooseCompany, setCartCompany } from "@/lib/data/buying-for";
import {
  addToCart as addToCartAction,
  lookUpCart,
  removeCartItem as removeCartItemAction,
  updateCartItem as updateCartItemAction,
} from "@/lib/data/cart";
import {
  addItemsToCart,
  type CartItemInput,
  type RefusedCartItem,
} from "@/lib/data/cart-items";
import type { QuantityRules } from "@/lib/data/quantity-rules";
import {
  whileReplacingCart,
  whileSettingQuantities,
  whileUsingCart,
} from "@/lib/utils/cart-lock";

interface CartContextType {
  cart: Cart | null;
  /**
   * Whether `cart` is what Spree holds. While false, `cart` is null because it
   * has not been read yet or the read failed, not because there is none.
   */
  cartKnown: boolean;
  /**
   * The company the customer buys for: the cart's, or before there is a cart
   * the one chosen for it. Null for themselves, and while it is not known.
   */
  buyingCompanyId: string | null;
  /** How many of each variant in the cart may be ordered, by variant id. */
  quantityRules: QuantityRules;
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
  /**
   * Adds many items to the cart at once. Resolves the items that
   * were refused, or null when nothing could be sent, which has already shown
   * its error. The drawer opens only when every item was added: it would
   * cover what the page says about the others.
   */
  addItems: (items: CartItemInput[]) => Promise<RefusedCartItem[] | null>;
  /** Resolves whether the line has the quantity now; a refusal has been shown. */
  updateItem: (lineItemId: string, quantity: number) => Promise<boolean>;
  removeItem: (lineItemId: string) => Promise<void>;
  /**
   * Makes the cart, or without one the next cart, a purchase for a company, or
   * with null for the customer themselves. The pages follow. Resolves whether it is; a failure has already shown its error.
   */
  buyFor: (companyId: string | null) => Promise<boolean>;
  /**
   * Resolves the cart this browser holds now, which another tab may have
   * changed. When it could not be read, the cart shown stays. `newer` is the
   * same cart as Spree just answered with it, shown until the read is done.
   */
  refreshCart: (newer?: Cart) => Promise<CartLookup>;
}

type CartLookup =
  | {
      success: true;
      cart: Cart | null;
      quantityRules: QuantityRules;
      nextCompanyId?: string;
      companyRefused?: boolean;
    }
  | { success: false; error: string };

/**
 * Why Spree left a line as it was. A quantity it can't accept is no error: the
 * cart comes back unchanged, with a warning about the item that was sent.
 */
function refusedChange(cart: Cart | null | undefined): string | undefined {
  return cart?.warnings?.find((warning) => warning.item_index === 0)?.message;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartKnown, setCartKnown] = useState(false);
  const [nextCompanyId, setNextCompanyId] = useState<string | null>(null);
  const [quantityRules, setQuantityRules] = useState<QuantityRules>({});
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("cart");
  const tb = useTranslations("buyingFor");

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

  const refreshCart = useCallback(
    async (newer?: Cart) => {
      // Shown before the read, so a change made while it runs is never undone.
      if (newer) setCart((shown) => (shown?.id === newer.id ? newer : shown));
      const lookup = await whileUsingCart(() => lookUpCart()).catch(
        (): CartLookup => ({ success: false, error: "" }),
      );
      if (lookup.success) {
        setCart(lookup.cart);
        setCartKnown(true);
        setQuantityRules(lookup.quantityRules);
        setNextCompanyId(lookup.nextCompanyId ?? null);
        // Said once: the choice is dropped by now.
        if (lookup.companyRefused) toast.error(tb("dropped"));
      }
      setLoading(false);
      return lookup;
    },
    [tb],
  );

  const mutateCart = useCallback(
    async (
      action: () => Promise<{
        success: boolean;
        cart?: Cart | null;
        quantityRules?: QuantityRules;
        error?: string;
        code?: string;
      }>,
      fallbackMessage: string,
      onSuccess?: (cart: Cart | null | undefined) => void,
      inLock = whileUsingCart,
    ) => {
      setUpdating(true);
      try {
        const result = await inLock(action);
        if (result.success) {
          setCart(result.cart ?? null);
          setCartKnown(true);
          setQuantityRules(result.quantityRules ?? {});
          onSuccess?.(result.cart);
          router.refresh();
          return true;
        }
        toast.error(
          isBuyingRefusal(result)
            ? tb("dropped")
            : result.error || fallbackMessage,
        );
        return false;
      } catch (error) {
        toast.error(error instanceof Error ? error.message : fallbackMessage);
        return false;
      } finally {
        setUpdating(false);
      }
    },
    [router, tb],
  );

  const addItem = useCallback(
    async (
      variantId: string,
      quantity = 1,
      recipient?: GiftCardRecipientParams,
    ) => {
      const added = await mutateCart(
        () => addToCartAction(variantId, quantity, recipient),
        t("failedToAddItem"),
        () => {
          hasUnshownItemRef.current = true;
          setIsOpen(true);
        },
      );
      // What can be added depends on what the cart holds, which another tab may
      // have changed: without a fresh cart, the next try would be refused too.
      if (!added) void refreshCart();
      return added;
    },
    [mutateCart, refreshCart, t],
  );

  const addItems = useCallback(
    async (items: CartItemInput[]) => {
      let refused: RefusedCartItem[] = [];
      const sent = await mutateCart(
        async () => {
          const result = await addItemsToCart(items);
          if (result.success) refused = result.refused;
          return result;
        },
        t("failedToAddItem"),
        () => {
          if (refused.length > 0) return;
          hasUnshownItemRef.current = true;
          setIsOpen(true);
        },
        whileSettingQuantities,
      );
      // An item may have been added without an answer. The shopper is told to
      // check the cart, so it has to be the one Spree holds.
      if (!sent || refused.some(({ reason }) => reason === "failed")) {
        await refreshCart();
      }
      return sent ? refused : null;
    },
    [mutateCart, refreshCart, t],
  );

  const updateItem = useCallback(
    async (lineItemId: string, quantity: number) => {
      let refusal: string | undefined;
      const answered = await mutateCart(
        () => updateCartItemAction(lineItemId, quantity),
        t("failedToUpdateItem"),
        (updated) => {
          refusal = refusedChange(updated);
          if (refusal) toast.error(refusal);
        },
      );
      return answered && !refusal;
    },
    [mutateCart, t],
  );

  const removeItem = useCallback(
    async (lineItemId: string) => {
      await mutateCart(
        () => removeCartItemAction(lineItemId),
        t("failedToRemoveItem"),
      );
    },
    [mutateCart, t],
  );

  const cartId = cart?.id;
  const buyFor = useCallback(
    async (companyId: string | null) => {
      // Without knowing the cart, the choice could miss the one there is.
      if (!cartKnown) return false;
      return mutateCart(
        async () => {
          const result = await (cartId
            ? setCartCompany(cartId, companyId)
            : chooseCompany(companyId));
          return !result.success && result.unavailable
            ? { success: false, error: tb("unavailable") }
            : result;
        },
        tb("failed"),
        (updated) => {
          setNextCompanyId(companyId);
          const removed = updated ? removedItemMessages(updated) : [];
          if (removed.length > 0) toast.error(removed.join(" "));
        },
        // A cart another tab read before the choice must not undo it.
        whileReplacingCart,
      );
    },
    [mutateCart, cartId, cartKnown, tb],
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
      setCartKnown(false);
      setLoading(false);
      return;
    }
    refreshCart();
  }, [refreshCart, pathname]);

  const buyingCompanyId = cart ? cart.company_id : nextCompanyId;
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
      cartKnown,
      buyingCompanyId,
      quantityRules,
      loading,
      updating,
      itemCount,
      isOpen,
      openCart,
      closeCart,
      markCartShown,
      addItem,
      addItems,
      updateItem,
      removeItem,
      buyFor,
      refreshCart,
    }),
    [
      cart,
      cartKnown,
      buyingCompanyId,
      quantityRules,
      loading,
      updating,
      itemCount,
      isOpen,
      openCart,
      closeCart,
      markCartShown,
      addItem,
      addItems,
      updateItem,
      removeItem,
      buyFor,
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
