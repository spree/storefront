import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { OrderDetail } from "@/components/account/OrderDetail";
import { ChevronLeft, PackageSearch } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getOrder } from "@/lib/data/orders";
import { ORDER_DETAIL_EXPAND } from "@/lib/utils/purchase";

interface OrderDetailPageProps {
  params: Promise<{
    country: string;
    locale: string;
    id: string;
  }>;
}

export default async function OrderDetailPage({
  params,
}: OrderDetailPageProps) {
  await connection();
  const { country, locale, id } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const basePath = `/${country}/${locale}`;
  const order = await getOrder(id, { expand: ORDER_DETAIL_EXPAND });

  // The history lists one row per checkout, so this id is a group's whenever
  // the basket reached several sellers — `/orders/:id` resolves either shape,
  // and the detail below renders the whole purchase from it.
  if (!order || order.completed_at === null) {
    return (
      <div className="space-y-6">
        <Link
          href={`${basePath}/account/orders`}
          className={accountTextLinkClassName}
        >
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

  return <OrderDetail order={order} basePath={basePath} locale={locale} />;
}
