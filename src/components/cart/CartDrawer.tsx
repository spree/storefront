"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { loadCartDrawer } from "@/components/cart/load-cart-drawer";
import { LazyOverlay } from "@/components/ui/lazy-overlay";
import { useCart } from "@/contexts/CartContext";

const importOverlay = () => loadCartDrawer().then((mod) => mod.CartDrawerSheet);

/**
 * The cart drawer, on every page. Its code loads when it first opens, or as
 * soon as a cart change starts, since adding a product opens it.
 */
export function CartDrawer() {
  const { isOpen, updating, closeCart } = useCart();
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

  return (
    <LazyOverlay
      load={importOverlay}
      open={isOpen}
      preload={updating}
      onCancel={closeCart}
    >
      {(CartDrawerSheet) => <CartDrawerSheet />}
    </LazyOverlay>
  );
}
