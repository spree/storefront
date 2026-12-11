import type { Payment } from "@spree/sdk";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { PaymentInfo } from "@/components/order/PaymentInfo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Tells the customer a placed order is still waiting for its payment. */
export function FailedPaymentNotice({ className }: { className?: string }) {
  const t = useTranslations("orders");

  return (
    <Alert variant="destructive" className={className}>
      <CircleAlert />
      <AlertTitle>{t("paymentFailedTitle")}</AlertTitle>
      <AlertDescription>{t("paymentFailedDescription")}</AlertDescription>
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

  return (
    <div className="mb-3 last:mb-0">
      <PaymentInfo payment={payment} currency={currency} />
      <p className="text-xs font-medium text-red-700 mt-1">
        {t("paymentDeclined")}
      </p>
    </div>
  );
}
