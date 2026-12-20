"use client";

import type { Cart } from "@spree/sdk";
import { CouponCode } from "@/components/checkout/CouponCode";
import { Summary } from "@/components/checkout/Summary";

interface CheckoutSidebarProps {
  cart: Cart;
  onApplyCode: (code: string) => Promise<{ success: boolean; error?: string }>;
  onRemoveDiscount: (
    code: string,
  ) => Promise<{ success: boolean; error?: string }>;
  onRemoveGiftCard: (
    giftCardId: string,
  ) => Promise<{ success: boolean; error?: string }>;
}

export function CheckoutSidebar({
  cart,
  onApplyCode,
  onRemoveDiscount,
  onRemoveGiftCard,
}: CheckoutSidebarProps) {
  return (
    <Summary
      cart={cart}
      codeForm={
        <CouponCode
          cart={cart}
          onApply={onApplyCode}
          onRemoveDiscount={onRemoveDiscount}
          onRemoveGiftCard={onRemoveGiftCard}
        />
      }
    />
  );
}
