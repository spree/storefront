import type { Payment } from "@spree/sdk";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** An older Spree API sends no failure reason, so the field is optional here. */
type FailedPaymentWithReason = Payment & {
  general_failure_kind?: string | null;
};

/**
 * The translation key for why a payment failed, or null when no reason was
 * recorded. `fraud_suspected` never reaches a storefront: the Store API
 * reports it as `declined`.
 */
function failureKey(payment: FailedPaymentWithReason): string | null {
  switch (payment.general_failure_kind) {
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
    <Alert variant="destructive" className={className}>
      <CircleAlert />
      <AlertTitle>{t("paymentFailedTitle")}</AlertTitle>
      <AlertDescription>
        {key ? t(`paymentFailureReason.${key}`) : t("paymentFailedDescription")}
      </AlertDescription>
    </Alert>
  );
}

/** The declined payment, listed with the order's payment details. */
export function DeclinedPayment({
  payment,
  currency,
}: {
  payment: Payment;
  currency: string;
}) {
  const t = useTranslations("orders");
  const key = failureKey(payment);

  return (
    <div className="mb-3 last:mb-0">
      <PaymentInfo payment={payment} currency={currency} />
      <p className="text-xs font-medium text-red-700 mt-1">
        {key ? t(`paymentFailureLabel.${key}`) : t("paymentDeclined")}
      </p>
    </div>
  );
}
