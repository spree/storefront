import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DemoNotice } from "@/components/layout/DemoNotice";
import { routeParams } from "@/i18n/route-params";
import { isWholesaleEnabled } from "@/lib/spree";

interface WholesaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

/**
 * Shell for the wholesale portal. The per-page <WholesaleGate> owns auth
 * branching and the portal chrome so the public apply page can render without
 * the gate.
 *
 * Wholesale is an opt-in addon: when it's disabled every route in this group
 * 404s here in one place (PLP/PDP/cart/quick-order/apply), so a DTC-only
 * storefront never exposes a broken gate.
 */
export default async function WholesaleLayout({
  children,
  params,
}: WholesaleLayoutProps) {
  if (!isWholesaleEnabled()) notFound();
  const { locale } = routeParams(await params);

  return (
    // The wholesale header has no announcement bar: only its bar (h-16,
    // xl:h-18) and border sit above sticky content such as the filter bar.
    <div className="flex min-h-screen flex-col bg-background [--site-header-height:calc(4rem+1px)] xl:[--site-header-height:calc(4.5rem+1px)]">
      <DemoNotice locale={locale} />
      {children}
    </div>
  );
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
