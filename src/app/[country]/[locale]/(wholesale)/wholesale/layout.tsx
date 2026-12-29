import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { routeParams } from "@/i18n/route-params";
import { isWholesaleEnabled } from "@/lib/spree";

interface WholesaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

/**
 * Root of the wholesale routes. It renders no header or footer: the per-page
 * <WholesaleGate> picks them by who is visiting, and (site)/layout.tsx adds the
 * store's own to the public application and sign-in pages.
 *
 * Wholesale is an opt-in addon: when it's disabled every route in this group
 * 404s here in one place (PLP/PDP/cart/quick-order/apply), so a DTC-only
 * storefront never exposes a broken gate.
 */
export default function WholesaleLayout({ children }: WholesaleLayoutProps) {
  if (!isWholesaleEnabled()) notFound();

  return children;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "wholesale",
  });
  return {
    title: t("portalTitle"),
    robots: { index: false, follow: false },
  };
}
