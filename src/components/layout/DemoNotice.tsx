import { getTranslations } from "next-intl/server";
import type { SupportedLocale } from "@/i18n/locales";
import { isDemoStore } from "@/lib/spree";

/**
 * Tells visitors of a demo store that nothing they order is real, on pages
 * without the storefront header's announcement bar: checkout and wholesale.
 * Renders nothing unless `SPREE_DEMO_STORE=true`.
 */
export async function DemoNotice({ locale }: { locale: SupportedLocale }) {
  if (!isDemoStore()) return null;
  const t = await getTranslations({ locale, namespace: "announcement" });

  return (
    <p className="bg-muted px-5 py-3 text-center text-sm text-foreground">
      {t("demoCheckout")}
    </p>
  );
}
