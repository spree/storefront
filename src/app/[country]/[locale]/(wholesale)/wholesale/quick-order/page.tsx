import { routeParams } from "@/i18n/route-params";
import { WholesaleGate } from "../_components/WholesaleGate";
import { QuickOrderView } from "./QuickOrderView";

interface QuickOrderPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function WholesaleQuickOrderPage({
  params,
}: QuickOrderPageProps) {
  const { country, locale } = routeParams(await params);
  return (
    <WholesaleGate basePath={`/${country}/${locale}`}>
      {() => <QuickOrderView />}
    </WholesaleGate>
  );
}
