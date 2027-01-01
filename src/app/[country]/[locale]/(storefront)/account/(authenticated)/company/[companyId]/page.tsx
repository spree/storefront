import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountInfoBlock,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CompanyFrame } from "@/components/company/CompanyFrame";
import { CompanyStatusNotice } from "@/components/company/CompanyStatusNotice";
import { ConfirmEmailNotice } from "@/components/company/ConfirmEmailNotice";
import { LeaveCompany } from "@/components/company/LeaveCompany";
import { ChevronRight } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import {
  buyableCompanies,
  can,
  companyOrdersScope,
  companyPath,
  companySections,
  roleLabel,
  tradingBlock,
} from "@/lib/companies";
import { getCompanyStanding } from "@/lib/data/companies";
import { getCustomer } from "@/lib/data/customer";
import { QUICK_ORDER_PATH } from "@/lib/quick-order";

interface CompanyPageProps {
  params: Promise<{ country: string; locale: string; companyId: string }>;
}

export default async function CompanyPage({ params }: CompanyPageProps) {
  await connection();
  const { country, locale, companyId } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const [t, tq, standing, customer] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "company" }),
    getTranslations({ locale: locale as Locale, namespace: "quickOrder" }),
    getCompanyStanding(),
    getCustomer(),
  ]);

  return (
    <CompanyFrame
      standing={standing}
      companyId={companyId}
      basePath={basePath}
      locale={locale}
    >
      {(company, { companies, memberships }) => {
        const block = tradingBlock(company, companies);
        const membership = memberships.find(
          ({ company_id }) => company_id === company.id,
        );
        const canBuy = buyableCompanies(companies).some(
          ({ id }) => id === company.id,
        );
        const confirmEmail = company.awaiting_email_confirmation === true;
        const descriptions = {
          members: t("membersDescription", { company: company.name }),
          addresses: t("addressesDescription", { company: company.name }),
          tax: t("taxDescription", { company: company.name }),
          orders:
            companyOrdersScope(company) === "company"
              ? t("ordersDescription", { company: company.name })
              : t("ownOrdersDescription", { company: company.name }),
        };

        return (
          <>
            {confirmEmail && customer && (
              <ConfirmEmailNotice email={customer.email} locale={locale} />
            )}
            {block && (
              <CompanyStatusNotice
                company={company}
                block={block}
                mayInvite={!confirmEmail}
                basePath={basePath}
                locale={locale}
              />
            )}
            <AccountSurface className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <AccountInfoBlock
                  label={t("yourRole")}
                  value={
                    membership
                      ? roleLabel(membership.role)
                      : t("inheritedAccess")
                  }
                />
                {!can(company, "write_company_carts") && (
                  <p className="mt-1 text-body font-light text-muted-foreground">
                    {t("cannotBuy")}
                  </p>
                )}
              </div>
              {membership && (
                <LeaveCompany
                  companyId={company.id}
                  companyName={company.name}
                  membershipId={membership.id}
                  basePath={basePath}
                />
              )}
            </AccountSurface>

            <ul className="grid gap-5 lg:grid-cols-2">
              {companySections(company).map((section) => (
                <li key={section}>
                  <SectionLink
                    href={companyPath(basePath, company.id, section)}
                    title={t(`sections.${section}`)}
                    description={descriptions[section]}
                  />
                </li>
              ))}
              {canBuy && (
                <li>
                  <SectionLink
                    href={`${basePath}${QUICK_ORDER_PATH}`}
                    title={tq("title")}
                    description={tq("description")}
                  />
                </li>
              )}
            </ul>
          </>
        );
      }}
    </CompanyFrame>
  );
}

function SectionLink({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex h-full items-start gap-4 border border-border bg-background p-5 text-foreground transition-colors hover:border-foreground focus-visible:border-foreground focus-visible:outline-none sm:p-7"
    >
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-body font-light text-muted-foreground">
          {description}
        </p>
      </div>
      <ChevronRight
        aria-hidden="true"
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
      />
    </Link>
  );
}
