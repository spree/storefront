import { routeParams } from "@/i18n/route-params";
import { requireSellerPages } from "@/lib/data/seller-pages";

interface SellersLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

/**
 * The one gate for every seller route: a store that doesn't show sellers has
 * no seller pages. The proxy answers full page loads with a 404 status before
 * this renders; this covers navigations, prefetches and anything the proxy
 * skips.
 */
export default async function SellersLayout({
  children,
  params,
}: SellersLayoutProps): Promise<React.ReactNode> {
  await requireSellerPages(routeParams(await params).locale);
  return children;
}
