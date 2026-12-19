"use client";

import type { CurrencyCode, Fulfillment } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  CheckoutErrors,
  CheckoutNotice,
  CheckoutRadioOption,
  checkoutOptionRowClassName,
} from "@/components/checkout/CheckoutSection";
import { RadioGroup } from "@/components/ui/radio-group";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { cn } from "@/lib/utils";

interface DeliveryMethodSectionProps {
  fulfillments: Fulfillment[];
  /** The cart's currency; delivery rates carry none of their own. */
  currency: CurrencyCode;
  onDeliveryRateSelect: (
    fulfillmentId: string,
    rateId: string,
  ) => Promise<void>;
  processing: boolean;
  errors?: string[];
}

export function DeliveryMethodSection({
  fulfillments,
  currency,
  onDeliveryRateSelect,
  processing,
  errors,
}: DeliveryMethodSectionProps) {
  const t = useTranslations("checkout");
  const formatMoney = useFormatMoney();

  return (
    <div className="space-y-5">
      <div className="scroll-mt-8">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {t("shippingMethod")}
        </h2>
        <CheckoutErrors errors={errors} className="mt-5" />
      </div>

      {fulfillments.length === 0 ? (
        <CheckoutNotice>
          <p>{t("enterShippingAddressForMethods")}</p>
        </CheckoutNotice>
      ) : (
        <div className="space-y-5">
          {fulfillments.map((fulfillment, index) => {
            const selectedRate = fulfillment.delivery_rates.find(
              (r) => r.selected,
            );
            return (
              <div key={fulfillment.id} className="space-y-3">
                {fulfillments.length > 1 && (
                  <p className="text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
                    {t("shipmentOf", {
                      current: index + 1,
                      total: fulfillments.length,
                    })}
                    {fulfillment.stock_location?.name && (
                      <span className="normal-case tracking-normal">
                        {" "}
                        &mdash;{" "}
                        {t("shipsFrom", {
                          location: fulfillment.stock_location.name,
                        })}
                      </span>
                    )}
                  </p>
                )}
                <RadioGroup
                  aria-label={
                    fulfillments.length > 1
                      ? `${t("shippingMethod")}: ${t("shipmentOf", { current: index + 1, total: fulfillments.length })}`
                      : t("shippingMethod")
                  }
                  value={selectedRate?.id ?? ""}
                  onValueChange={(rateId) =>
                    onDeliveryRateSelect(fulfillment.id, rateId)
                  }
                  disabled={processing}
                  className="gap-0 overflow-hidden rounded-none border border-border"
                >
                  {fulfillment.delivery_rates.map((rate, rateIndex) => (
                    <CheckoutRadioOption
                      key={rate.id}
                      value={rate.id}
                      label={rate.name}
                      trailing={formatMoney(rate.cost, currency)}
                      className={cn(
                        "px-5 py-4",
                        checkoutOptionRowClassName(rate.selected, rateIndex),
                      )}
                    />
                  ))}
                </RadioGroup>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
