import type { Company, LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  AccountSurface,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { CircleAlert, Clock } from "@/components/ui/icons";
import { can, companyPath, type TradingBlock } from "@/lib/companies";
import { getStore } from "@/lib/data/store";

interface CompanyStatusNoticeProps {
  company: Company;
  block: TradingBlock;
  /** False while Spree may refuse invitations until an email is confirmed. */
  mayInvite: boolean;
  basePath: string;
  locale: LocaleCode;
}

/**
 * Says why nobody can buy for a company, and what its members can do about it.
 * Spree gives no reason for a refusal and no way to appeal, so those lead to
 * the store.
 */
export async function CompanyStatusNotice({
  company,
  block,
  mayInvite,
  basePath,
  locale,
}: CompanyStatusNoticeProps) {
  const [t, store] = await Promise.all([
    getTranslations({
      locale: locale as Locale,
      namespace: "company.status",
    }),
    getStore(locale),
  ]);
  const { status, parent } = block;
  const pending = status === "pending";
  const Icon = pending ? Clock : CircleAlert;
  const email = store.customer_support_email;

  return (
    <AccountSurface className="flex gap-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-foreground">
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0 max-w-2xl flex-1 space-y-3 text-body font-light text-muted-foreground">
        <h2 className="text-xl font-light tracking-tight break-words text-foreground">
          {parent
            ? t("parent.title", { company: company.name })
            : t(`${status}.title`, { company: company.name })}
        </h2>
        <p>
          {parent
            ? t(`parent.${status}`, { parent: parent.name })
            : t(`${status}.description`, { company: company.name })}
        </p>
        {pending ? (
          <PendingSteps
            company={company}
            // The email goes to whoever registered the company above.
            own={parent === null}
            mayInvite={mayInvite}
            basePath={basePath}
            locale={locale}
          />
        ) : (
          email && (
            <a href={`mailto:${email}`} className={accountTextLinkClassName}>
              {t("contactStore")}
            </a>
          )
        )}
      </div>
    </AccountSurface>
  );
}

/** What happens to a waiting company next, and what can be done meanwhile. */
async function PendingSteps({
  company,
  own,
  mayInvite,
  basePath,
  locale,
}: {
  company: Company;
  own: boolean;
  mayInvite: boolean;
  basePath: string;
  locale: LocaleCode;
}) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "company.status.pending",
  });
  const steps = [
    ...(can(company, "write_company_addresses")
      ? [{ section: "addresses" as const, label: t("addAddresses") }]
      : []),
    ...(mayInvite && can(company, "write_company_members")
      ? [{ section: "members" as const, label: t("inviteColleagues") }]
      : []),
  ];

  return (
    <>
      {own && (
        <div className="pt-3">
          <h3 className="text-body font-normal text-foreground">
            {t("nextTitle")}
          </h3>
          <p className="mt-1">{t("next")}</p>
        </div>
      )}
      {steps.length > 0 && (
        <div className="pt-3">
          <h3 className="text-body font-normal text-foreground">
            {t("meanwhileTitle")}
          </h3>
          <ul className="mt-1 space-y-1">
            {steps.map(({ section, label }) => (
              <li key={section}>
                <Link
                  href={companyPath(basePath, company.id, section)}
                  className={accountTextLinkClassName}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
