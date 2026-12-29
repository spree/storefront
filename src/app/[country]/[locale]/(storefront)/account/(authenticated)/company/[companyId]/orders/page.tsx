import type { Order, OrderGroup } from "@spree/sdk";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { OrderList } from "@/components/account/OrderList";
import { IndexPagination } from "@/components/collections/IndexPagination";
import { CompanyFrame } from "@/components/company/CompanyFrame";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { ShoppingBag } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { companyOrdersScope, companyPath } from "@/lib/companies";
import { getCompanyOrders, getCompanyStanding } from "@/lib/data/companies";

const PAGE_SIZE = 25;

interface CompanyOrdersPageProps {
  params: Promise<{ country: string; locale: string; companyId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

export default async function CompanyOrdersPage({
  params,
  searchParams,
}: CompanyOrdersPageProps) {
  await connection();
  const [{ country, locale, companyId }, { page: pageParam }] =
    await Promise.all([params.then(routeParams), searchParams]);
  const page = Math.max(Number.parseInt(String(pageParam), 10) || 1, 1);
  const basePath = `/${country}/${locale}`;
  const [t, standing, orders] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "company" }),
    getCompanyStanding(),
    getCompanyOrders(companyId, { page, limit: PAGE_SIZE }),
  ]);

  return (
    <CompanyFrame
      standing={standing}
      companyId={companyId}
      section="orders"
      basePath={basePath}
      locale={locale}
    >
      {(company) => {
        if (!orders.success) {
          return <CompanyProblem reason={orders.reason} locale={locale} />;
        }
        const everyone = companyOrdersScope(company) === "company";
        const title = everyone ? t("companyOrders") : t("ownOrders");
        const description = everyone
          ? t("ordersDescription", { company: company.name })
          : t("ownOrdersDescription", { company: company.name });
        const ordersPath = companyPath(basePath, company.id, "orders");
        const { data, meta } = orders.data;

        if (data.length === 0) {
          return (
            <>
              <AccountSurface>
                <AccountSectionHeader
                  as="h1"
                  title={title}
                  description={description}
                />
              </AccountSurface>
              <AccountEmptyState
                icon={<ShoppingBag aria-hidden="true" className="h-5 w-5" />}
                title={t("noOrders")}
              />
            </>
          );
        }

        const orderNote = (order: Order | OrderGroup): string | null => {
          const boughtFor =
            "company_name" in order && order.company_id !== company.id
              ? order.company_name
              : null;
          return (
            [
              boughtFor,
              everyone ? (order.buyer?.full_name ?? order.email) : null,
            ]
              .filter(Boolean)
              .join(" · ") || null
          );
        };

        return (
          <>
            <OrderList
              orders={data}
              basePath={basePath}
              locale={locale}
              title={title}
              description={description}
              orderHref={(order) => `${ordersPath}/${order.id}`}
              orderNote={orderNote}
            />
            {meta.pages > 1 && (
              <IndexPagination
                page={page}
                pages={meta.pages}
                href={(target) => `${ordersPath}?page=${target}`}
                label={t("ordersPagination")}
                previousLabel={t("previousPage")}
                nextLabel={t("nextPage")}
                pageLabel={t("pageOf", { page, pages: meta.pages })}
              />
            )}
          </>
        );
      }}
    </CompanyFrame>
  );
}
