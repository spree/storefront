import type { CurrencyCode } from "@spree/sdk";
import {
  type CreditCard,
  compareMoney,
  type Payment,
  type StoreCredit,
} from "@spree/sdk";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { CardBrandIcon } from "@/components/ui/card-brand-icon";
import { CreditCard as CreditCardIcon, Wallet } from "@/components/ui/icons";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { getCardLabel } from "@/lib/utils/credit-card";
import { paymentSourceDetails } from "@/lib/utils/payment-source";

interface PaymentInfoProps {
  payment: Payment;
  /** The order's currency; payments carry none of their own. */
  currency: CurrencyCode;
  /**
   * What gift cards paid on the order. A gift card is redeemed as store
   * credit, so a store credit payment of exactly this amount is the gift card.
   */
  giftCardTotal?: string | null;
  /**
   * Leaves out what is left on the store credit or gift card. Set when the
   * reader is not the buyer, whose balance it is.
   */
  hideBalance?: boolean;
}

export function PaymentInfo({
  payment,
  currency,
  giftCardTotal,
  hideBalance = false,
}: PaymentInfoProps) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const formatMoney = useFormatMoney();
  const source = payment.source;

  if (payment.source_type === "credit_card" && source) {
    const card = source as CreditCard;
    return (
      <div className="flex items-center gap-3">
        <CardBrandIcon brand={card.brand} />
        <div>
          <p className="text-body font-light text-foreground">
            {t("cardEndingIn", {
              label: getCardLabel(card.brand),
              digits: card.last4,
            })}
          </p>
          <p className="text-body font-light text-muted-foreground">
            {t("cardExpires", {
              month: String(card.month).padStart(2, "0"),
              year: card.year,
            })}
          </p>
        </div>
      </div>
    );
  }

  if (payment.source_type === "store_credit" && source) {
    const credit = source as StoreCredit;
    const paidByGiftCard =
      !!giftCardTotal &&
      !!payment.amount &&
      compareMoney(payment.amount, giftCardTotal) === 0;
    const label = paidByGiftCard ? tc("giftCard") : t("storeCredit");
    return (
      <div>
        <p className="text-body font-light text-foreground">{label}</p>
        <p className="text-body font-light text-muted-foreground">
          {hideBalance
            ? formatMoney(payment.amount, currency)
            : t("storeCreditApplied", {
                amount: formatMoney(payment.amount, currency),
                remaining: formatMoney(
                  credit.amount_remaining,
                  credit.currency,
                ),
              })}
        </p>
      </div>
    );
  }

  // Any other method (BLIK, Klarna, PayPal…): its logo where there is one,
  // in the frame card logos use, and otherwise a generic mark for its kind.
  const { name, logo, isCard } = paymentSourceDetails(payment);
  const FallbackIcon = isCard ? CreditCardIcon : Wallet;
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="relative flex h-[26px] w-10 shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-border bg-white"
      >
        {logo ? (
          <Image
            src={logo}
            alt=""
            fill
            unoptimized
            className="object-contain p-0.5"
          />
        ) : (
          <FallbackIcon className="size-4 text-muted-foreground" />
        )}
      </span>
      <div>
        <p className="text-body font-light text-foreground">{name}</p>
        <p className="text-body font-light text-muted-foreground">
          {formatMoney(payment.amount, currency)}
        </p>
      </div>
    </div>
  );
}
