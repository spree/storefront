import type { Company, LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  AccountPill,
  AccountSurface,
  accountEyebrowClassName,
} from "@/components/account/AccountUi";
import {
  type CompanySection,
  companyPath,
  companySections,
  companyTree,
  tradingBlock,
} from "@/lib/companies";
import type { CompanyRead, CompanyStanding } from "@/lib/data/companies";
import { cn } from "@/lib/utils";
import { CompanyProblem } from "./CompanyProblem";
import { CompanySwitcher } from "./CompanySwitcher";

interface CompanyFrameProps {
  standing: CompanyRead<CompanyStanding>;
  companyId: string;
  /** The section shown; the company's overview when left out. */
  section?: CompanySection;
  basePath: string;
  locale: LocaleCode;
  children: (company: Company, standing: CompanyStanding) => ReactNode;
}

/**
 * What every page of a company shares: its name, the way to the customer's
 * other companies and the sections their role lets them open. A company they
 * may not act for looks the same as one that does not exist.
 */
export async function CompanyFrame({
  standing,
  companyId,
  section,
  basePath,
  locale,
  children,
}: CompanyFrameProps) {
  if (!standing.success) {
    return <CompanyProblem reason={standing.reason} locale={locale} />;
  }
  const { companies } = standing.data;
  const company = companies.find(({ id }) => id === companyId);
  if (!company) return <CompanyProblem reason="not_found" locale={locale} />;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "company",
  });
  const parent = company.ancestors.at(-1);
  const Name = section ? "p" : "h1";
  const block = tradingBlock(company, companies);
  const tabs = [
    { label: t("overview"), section: undefined },
    ...companySections(company).map((name) => ({
      label: t(`sections.${name}`),
      section: name,
    })),
  ];

  return (
    <div className="space-y-6">
      <AccountSurface className="pb-0 sm:pb-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className={accountEyebrowClassName}>
              {parent ? t("partOf", { company: parent.name }) : t("title")}
            </p>
            <Name className="mt-3 text-2xl leading-tight font-light tracking-tight break-words text-foreground">
              {company.name}
            </Name>
            {/* Its own status; the overview explains one above it. */}
            {block && !block.parent && (
              <AccountPill className="mt-3">
                {t(`status.labels.${block.status}`)}
              </AccountPill>
            )}
          </div>
          {companies.length > 1 && (
            <CompanySwitcher
              current={company.id}
              options={companyTree(companies).map((item) => ({
                id: item.company.id,
                name: item.company.name,
                depth: item.depth,
                // The same section there, if the role in it allows that.
                href: companyPath(
                  basePath,
                  item.company.id,
                  section && companySections(item.company).includes(section)
                    ? section
                    : undefined,
                ),
              }))}
            />
          )}
        </div>
        <nav
          aria-label={t("sectionsLabel")}
          className="mt-6 -mb-px flex gap-6 overflow-x-auto"
        >
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              href={companyPath(basePath, company.id, tab.section)}
              aria-current={tab.section === section ? "page" : undefined}
              className={cn(
                "shrink-0 border-b py-3 text-body font-light transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
                tab.section === section
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </AccountSurface>

      {children(company, standing.data)}
    </div>
  );
}
