"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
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
  const { isOpen, updating, closeCart } = useCart();
  const mounted = useOverlayMounted(isOpen || updating);
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);

  // Close when navigating. Done here and not in the sheet, so a drawer whose
  // code is still loading doesn't open on the next page.
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      closeCart();
    }
  }, [pathname, closeCart]);

  return mounted ? <CartDrawerSheet /> : null;
}
