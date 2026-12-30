"use client";

import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  CheckoutErrors,
  CheckoutSectionHeader,
} from "@/components/checkout/CheckoutSection";
import { BuyingForSelect } from "@/components/company/BuyingForSelect";
import type { BuyingChoices } from "@/lib/companies";

const LABEL_ID = "checkout-buying-for";
const ERROR_ID = "checkout-buying-for-errors";

/** Who the order is for: it sets the prices, addresses and terms below. */
export function BuyingForSection({
  cart,
  choices,
  onChoose,
  processing,
  errors,
}: {
  cart: Cart;
  choices: BuyingChoices;
  onChoose: (companyId: string | null) => void;
  processing?: boolean;
  errors?: string[];
}) {
  const t = useTranslations("buyingFor");
  const hasErrors = !!errors && errors.length > 0;

  return (
    <section className="space-y-5">
      <CheckoutSectionHeader
        title={<span id={LABEL_ID}>{t("title")}</span>}
        description={t("description")}
      />
      {hasErrors && (
        <div id={ERROR_ID}>
          <CheckoutErrors errors={errors} />
        </div>
      )}
      <BuyingForSelect
        cart={cart}
        choices={choices}
        labelledBy={LABEL_ID}
        errorId={hasErrors ? ERROR_ID : undefined}
        disabled={processing}
        onChoose={onChoose}
        className="w-full"
      />
    </section>
  );
}
