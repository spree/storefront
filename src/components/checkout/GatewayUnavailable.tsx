import { useTranslations } from "next-intl";

/**
 * Shown in place of a payment form when no gateway handles the method, or when
 * Spree sent it or its session without what the gateway needs, such as a key.
 */
export function GatewayUnavailable() {
  const t = useTranslations("checkout");
  return (
    <div className="border border-border px-4 py-3">
      <p className="text-body font-light text-muted-foreground">
        {t("unsupportedGateway")}
      </p>
    </div>
  );
}
