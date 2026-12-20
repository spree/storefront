import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { OrderList } from "@/components/account/OrderList";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getOrders } from "@/lib/data/orders";

interface OrdersPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function OrdersPage({ params }: OrdersPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const ta = await getTranslations({
    locale: locale as Locale,
    namespace: "account",
  });
  const basePath = `/${country}/${locale}`;

  const response = await getOrders({ limit: 50 });
  const orders = response.data.filter((order) => order.completed_at !== null);

  if (orders.length === 0) {
    return (
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader
            as="h1"
            title={t("orderHistory")}
            description={ta("orderHistoryDescription")}
          />
        </AccountSurface>
        <AccountEmptyState
          icon={<ShoppingBag aria-hidden="true" className="h-5 w-5" />}
          title={t("noOrders")}
          description={t("noOrdersDescription")}
          action={
            <Button asChild>
              <Link href={`${basePath}/products`}>{t("startShopping")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return <OrderList orders={orders} basePath={basePath} locale={locale} />;
}
