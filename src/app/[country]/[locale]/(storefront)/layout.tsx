import { SiteLayout } from "@/components/layout/SiteLayout";
import { routeParams } from "@/i18n/route-params";

interface StorefrontLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

export default async function StorefrontLayout({
  children,
  params,
}: StorefrontLayoutProps) {
  const { country, locale } = routeParams(await params);

  return (
    <SiteLayout country={country} locale={locale}>
      {children}
    </SiteLayout>
  );
}
