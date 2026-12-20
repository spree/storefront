"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  headerCountBadgeClass,
  headerIconActionClass,
} from "@/components/layout/link-styles";
import { ShoppingBag } from "@/components/ui/icons";
import { useCart } from "@/contexts/CartContext";

/** The cart action: a cart icon with the number of items in a small badge. */
export function CartButton() {
  const t = useTranslations("header");
  const { itemCount, openCart } = useCart();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const count = mounted ? itemCount : 0;

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={t("openCart")}
      className={headerIconActionClass}
    >
      <ShoppingBag aria-hidden="true" className="size-6" />
      {count > 0 && (
        <span aria-hidden="true" className={headerCountBadgeClass}>
          {count}
        </span>
      )}
    </button>
  );
}
