"use client";

import type { GiftCard, GiftCardStatus } from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Check, ClipboardCopy } from "@/components/ui/icons";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";
import {
  AccountPill,
  AccountSurface,
  accountTextLinkClassName,
} from "./AccountUi";

function getStateLabel(
  state: GiftCardStatus,
  t: ReturnType<typeof useTranslations<"giftCards">>,
): string {
  switch (state) {
    case "active":
      return t("active");
    case "partially_redeemed":
      return t("partiallyUsed");
    case "redeemed":
      return t("fullyRedeemed");
    case "canceled":
      return t("canceled");
    case "expired":
      return t("expired");
    default:
      return state;
  }
}

function CopyButton({ code }: { code: string }) {
  const t = useTranslations("giftCards");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const textArea = document.createElement("textarea");
      textArea.value = code;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    }
    setCopied(true);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={t("copyCodeToClipboard")}
      className={cn(accountTextLinkClassName, "cursor-pointer")}
    >
      {copied ? (
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <ClipboardCopy aria-hidden="true" className="h-3.5 w-3.5" />
      )}
      <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
    </button>
  );
}

function GiftCardItem({ card }: { card: GiftCard }) {
  const t = useTranslations("giftCards");
  const locale = useLocale();
  const formatMoney = useFormatMoney();
  const usagePercentage =
    Number(card.amount) > 0
      ? Math.round((Number(card.amount_used) / Number(card.amount)) * 100)
      : 0;

  return (
    <AccountSurface>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-body font-light text-foreground">{card.code}</p>
            <AccountPill>
              {getStateLabel(card.expired ? "expired" : card.status, t)}
            </AccountPill>
            <CopyButton code={card.code} />
          </div>
          <ul className="mt-4 space-y-2 text-body font-light text-muted-foreground">
            <li>
              {card.expires_at
                ? t("expiresOn", {
                    date: formatDate(card.expires_at, "-", locale),
                  })
                : t("noExpiration")}
            </li>
            <li>
              {t("usedAmount", {
                amount: formatMoney(card.amount_used, card.currency),
              })}
            </li>
            <li>
              {t("totalAmountWithValue", {
                amount: formatMoney(card.amount, card.currency),
              })}
            </li>
            {card.redeemed_at && (
              <li>
                {t("fullyRedeemedOnDate", {
                  date: formatDate(card.redeemed_at, "-", locale),
                })}
              </li>
            )}
          </ul>
        </div>
        <div className="shrink-0 lg:text-right">
          <p className="text-xl font-normal text-foreground">
            {formatMoney(card.amount_remaining, card.currency)}
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground uppercase">
            {t("remaining")}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-border pt-5">
        <div className="h-1 w-full bg-muted" aria-hidden="true">
          <div
            className="h-1 bg-foreground transition-[width] motion-reduce:transition-none"
            style={{ width: `${Math.min(usagePercentage, 100)}%` }}
          />
        </div>
        <p className="mt-2 text-body font-light text-muted-foreground">
          {t("percentUsed", { percent: usagePercentage })}
        </p>
      </div>
    </AccountSurface>
  );
}

// The API's `active` is false for a partly used card, which can still be spent.
function isSpendable(card: GiftCard): boolean {
  return (
    !card.expired &&
    (card.status === "active" || card.status === "partially_redeemed")
  );
}

interface GiftCardListProps {
  cards: GiftCard[];
}

export function GiftCardList({ cards }: GiftCardListProps) {
  const t = useTranslations("giftCards");
  const activeCards = cards.filter(isSpendable);
  const inactiveCards = cards.filter((c) => !isSpendable(c));

  return (
    <>
      {activeCards.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-[0.8125rem] text-muted-foreground uppercase">
            {t("activeGiftCardsCount", { count: activeCards.length })}
          </h2>
          <div className="space-y-4">
            {activeCards.map((card) => (
              <GiftCardItem key={card.id} card={card} />
            ))}
          </div>
        </section>
      )}

      {inactiveCards.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-[0.8125rem] text-muted-foreground uppercase">
            {t("expiredRedeemedCount", { count: inactiveCards.length })}
          </h2>
          <div className="space-y-4">
            {inactiveCards.map((card) => (
              <GiftCardItem key={card.id} card={card} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
