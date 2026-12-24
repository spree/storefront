"use client";

import dynamic from "next/dynamic";
import { loadCartDrawer } from "@/components/cart/load-cart-drawer";
import { useCart } from "@/contexts/CartContext";
import { useOverlayMounted } from "@/hooks/useLazyOverlay";

const CartDrawerSheet = dynamic(
  () => loadCartDrawer().then((mod) => ({ default: mod.CartDrawerSheet })),
  { loading: () => null },
);

/**
 * The cart drawer, on every page. Its code loads when it first opens, or as
 * soon as a cart change starts, since adding a product opens it.
 */
export function CartDrawer() {
  const { isOpen, updating } = useCart();
  const mounted = useOverlayMounted(isOpen || updating);

  return mounted ? <CartDrawerSheet /> : null;
}
