import { SiteLayout } from "@/components/layout/SiteLayout";
import { routeParams } from "@/i18n/route-params";

interface WholesaleSiteLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

/**
 * The application and sign-in pages are for visitors who are not in the portal
 * yet, so they keep the store's own header and footer. Pages behind
 * <WholesaleGate> get theirs from the gate, which knows who is visiting.
 */
export default async function WholesaleSiteLayout({
  children,
  params,
}: WholesaleSiteLayoutProps) {
  const { country, locale } = routeParams(await params);

  return (
    <SiteLayout country={country} locale={locale}>
      {children}
    </SiteLayout>
  );
}
