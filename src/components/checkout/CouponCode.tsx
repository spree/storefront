"use client";

import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tag, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useFormatMoney } from "@/hooks/useFormatMoney";

interface CouponCodeProps {
  cart: Cart;
  onApply: (code: string) => Promise<{ success: boolean; error?: string }>;
  onRemoveDiscount: (
    code: string,
  ) => Promise<{ success: boolean; error?: string }>;
  onRemoveGiftCard: (
    giftCardId: string,
  ) => Promise<{ success: boolean; error?: string }>;
}

export function CouponCode({
  cart,
  onApply,
  onRemoveDiscount,
  onRemoveGiftCard,
}: CouponCodeProps) {
  const t = useTranslations("coupon");
  const formatMoney = useFormatMoney();
  const [code, setCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const appliedDiscounts = cart.discounts || [];
  const couponPromotions = appliedDiscounts.filter(
    (p): p is typeof p & { code: string } => !!p.code,
  );
  const appliedGiftCard = cart.gift_card;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;

    setApplying(true);
    setError(null);

    try {
      const result = await onApply(code.trim());
      if (result.success) {
        setCode("");
      } else {
        setError(result.error || t("invalidCode"));
      }
    } catch {
      setError(t("invalidCode"));
    } finally {
      setApplying(false);
    }
  };

  const handleRemoveDiscount = async (discountCode: string) => {
    setRemoving(discountCode);
    setError(null);

    try {
      const result = await onRemoveDiscount(discountCode);
      if (!result.success) {
        setError(result.error || t("failedToRemove"));
      }
    } catch {
      setError(t("failedToRemove"));
    } finally {
      setRemoving(null);
    }
  };

  const handleRemoveGiftCard = async () => {
    if (!appliedGiftCard) return;

    setRemoving(appliedGiftCard.id);
    setError(null);

    try {
      const result = await onRemoveGiftCard(appliedGiftCard.id);
      if (!result.success) {
        setError(result.error || t("failedToRemoveGiftCard"));
      }
    } catch {
      setError(t("failedToRemoveGiftCard"));
    } finally {
      setRemoving(null);
    }
  };

  // Hide the input only when both a coupon and a gift card are applied
  const hasAllCodesApplied = couponPromotions.length > 0 && !!appliedGiftCard;
  const hasAppliedCodes = couponPromotions.length > 0 || !!appliedGiftCard;

  return (
    <div className="space-y-3">
      {/* Apply new code — single input for discount codes and gift cards */}
      {!hasAllCodesApplied && (
        <form onSubmit={handleApply} className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              aria-invalid={!!error}
              aria-describedby={error ? "checkout-code-error" : undefined}
              className="bg-background px-4"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            className="px-5"
            disabled={applying || !code.trim()}
          >
            {applying ? t("applying") : t("apply")}
          </Button>
        </form>
      )}

      {error && (
        <p
          id="checkout-code-error"
          className="text-sm font-light text-destructive"
        >
          {error}
        </p>
      )}

      {/* Applied discount codes and gift card */}
      {hasAppliedCodes && (
        <div className="flex flex-wrap items-center gap-3">
          {couponPromotions.map((promotion) => (
            <div
              key={promotion.id}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5"
            >
              <div className="flex min-w-0 items-center gap-2 text-sm font-light">
                <Tag
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-muted-foreground"
                />
                <span className="truncate font-normal text-foreground">
                  {promotion.code || promotion.name}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {formatMoney(promotion.amount, cart.currency)}
                </span>
              </div>
              {promotion.code && (
                <RemoveCodeButton
                  onClick={() => handleRemoveDiscount(promotion.code)}
                  disabled={removing === promotion.code}
                  label={t("removeCoupon", {
                    code: promotion.code || promotion.name,
                  })}
                />
              )}
            </div>
          ))}

          {appliedGiftCard && (
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5">
              <div className="flex min-w-0 items-center gap-2 text-sm font-light">
                <Tag
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-muted-foreground"
                />
                <span className="truncate font-normal text-foreground">
                  {t("giftCardCode", { code: appliedGiftCard.code })}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  -{formatMoney(cart.gift_card_total, cart.currency)}
                </span>
              </div>
              <RemoveCodeButton
                onClick={handleRemoveGiftCard}
                disabled={removing === appliedGiftCard.id}
                label={t("removeGiftCard")}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RemoveCodeButton({
  onClick,
  disabled,
  label,
}: {
  onClick: () => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="relative inline-flex shrink-0 cursor-pointer items-center justify-center text-muted-foreground transition-colors before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-x-1/2 before:-translate-y-1/2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-55"
    >
      <X aria-hidden="true" className="size-3.5" />
    </button>
  );
}
