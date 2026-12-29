import type { CurrencyCode, Payment } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { CircleAlert } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * The translation key for why a payment failed, or null when no reason was
 * recorded. `fraud_suspected` never reaches a storefront: the Store API
 * reports it as `declined`.
 */
function failureKey(payment: Payment): string | null {
  switch (payment.failure_category) {
    case "declined":
    case "fraud_suspected":
      return "declined";
    case "action_required":
      return "actionRequired";
    case "incorrect_details":
      return "incorrectDetails";
    case "source_invalid":
      return "sourceInvalid";
    case "processing_error":
      return "processingError";
    default:
      return null;
  }
}

/** Tells the customer a placed order is still waiting for its payment, and why. */
export function FailedPaymentNotice({
  payment,
  className,
}: {
  payment: Payment;
  className?: string;
}) {
  const t = useTranslations("orders");
  const key = failureKey(payment);

  return (
    <div
      role="alert"
      className={cn(
        "flex gap-3 border border-destructive/35 bg-destructive/5 p-4 text-body font-light text-destructive",
        className,
      )}
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-normal">{t("paymentFailedTitle")}</p>
        <p className="mt-2">
          {key
            ? t(`paymentFailureReason.${key}`)
            : t("paymentFailedDescription")}
        </p>
      </div>
    </div>
  );
}

/** The declined payment, listed with the order's payment details. */
export function DeclinedPayment({
  payment,
  currency,
  hideBalance,
}: {
  payment: Payment;
  currency: CurrencyCode;
  /** Set when the reader is not the buyer; see `PaymentInfo`. */
  hideBalance?: boolean;
}) {
  const t = useTranslations("orders");
  const key = failureKey(payment);

  return (
    <div className="mb-3 last:mb-0">
      <PaymentInfo
        payment={payment}
        currency={currency}
        hideBalance={hideBalance}
      />
      <p className="mt-1 text-body font-light text-destructive">
        {key ? t(`paymentFailureLabel.${key}`) : t("paymentDeclined")}
      </p>
    </div>
  );
}
