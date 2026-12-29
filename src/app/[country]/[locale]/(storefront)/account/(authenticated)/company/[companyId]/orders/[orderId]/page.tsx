import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { OrderDetail } from "@/components/account/OrderDetail";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { ChevronLeft, PackageSearch } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { companyPath } from "@/lib/companies";
import { getCompanyOrder } from "@/lib/data/companies";
import { getCustomer } from "@/lib/data/customer";

interface CompanyOrderPageProps {
  params: Promise<{
    country: string;
    locale: string;
    companyId: string;
    orderId: string;
  }>;
}

export default async function CompanyOrderPage({
  params,
}: CompanyOrderPageProps) {
  await connection();
  const { country, locale, companyId, orderId } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const backHref = companyPath(basePath, companyId, "orders");
  const [t, order, customer] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "orders" }),
    getCompanyOrder(companyId, orderId),
    getCustomer().catch(() => null),
  ]);

  if (!order.success) {
    return <CompanyProblem reason={order.reason} locale={locale} />;
  }
  if (!order.data) {
    return (
      <div className="space-y-6">
        <Link href={backHref} className={accountTextLinkClassName}>
          <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {t("backToOrders")}
        </Link>
        <AccountEmptyState
          as="h1"
          icon={<PackageSearch aria-hidden="true" className="h-5 w-5" />}
          title={t("orderNotFound")}
          description={t("orderNotFoundDescription")}
        />
      </div>
    );
  }

  const { buyer, email } = order.data;
  const boughtFor =
    "company_name" in order.data ? order.data.company_name : null;
  const isOwn = customer !== null && buyer?.id === customer.id;

  return (
    <OrderDetail
      order={order.data}
      basePath={basePath}
      locale={locale}
      backHref={backHref}
      note={[boughtFor, buyer?.full_name, email].filter(Boolean).join(" · ")}
      companyId={isOwn ? undefined : companyId}
    />
  );
}
