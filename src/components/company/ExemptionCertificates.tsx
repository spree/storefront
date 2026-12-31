"use client";

import type {
  Company,
  Country,
  TaxExemptionCertificate,
  TaxExemptionReason,
} from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import {
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { certificateState, taxAccess, taxOwner } from "@/lib/companies";
import { withdrawExemptionCertificate } from "@/lib/data/companies";
import { formatDate } from "@/lib/utils/format";
import { ConfirmButton } from "./ConfirmButton";
import { SendCertificate } from "./SendCertificate";
import { useCompanyAction } from "./useCompanyAction";

interface ExemptionCertificatesProps {
  company: Company;
  certificates: TaxExemptionCertificate[];
  /** Why the store lets a company buy without tax; null when unknown. */
  reasons: TaxExemptionReason[] | null;
  countries: Country[];
  /** The country in the URL. */
  country: string;
}

/** A company's exemption certificates, and sending a new one. */
export function ExemptionCertificates({
  company,
  certificates,
  reasons,
  countries,
  country,
}: ExemptionCertificatesProps) {
  const t = useTranslations("company.tax");
  const [sending, setSending] = useState(false);
  const access = taxAccess(company);
  const canEdit = access === "edit";

  return (
    <AccountSurface>
      <AccountSectionHeader
        title={t("certificates")}
        description={
          canEdit
            ? t("certificatesDescription", { company: company.name })
            : t(`certificateAccess.${access}`, {
                company: company.name,
                owner: taxOwner(company).name,
              })
        }
        action={
          canEdit &&
          !sending &&
          reasons !== null &&
          reasons.length > 0 && (
            <Button type="button" size="sm" onClick={() => setSending(true)}>
              {t("addCertificate")}
            </Button>
          )
        }
      />
      {canEdit && !reasons?.length && (
        <p className="mt-6 text-body font-light text-muted-foreground">
          {reasons ? t("noReasons") : t("reasonsUnavailable")}
        </p>
      )}
      {canEdit && sending && reasons && (
        <SendCertificate
          companyId={company.id}
          reasons={reasons}
          countries={countries}
          country={country}
          onClose={() => setSending(false)}
        />
      )}
      {certificates.length === 0 ? (
        <p className="mt-6 text-body font-light text-muted-foreground">
          {t("noCertificates")}
        </p>
      ) : (
        <ul className="mt-6">
          {certificates.map((certificate) => (
            <Certificate
              key={certificate.id}
              certificate={certificate}
              canEdit={canEdit}
              // Asked under the company in the address, which a division's
              // member may read.
              companyId={company.id}
            />
          ))}
        </ul>
      )}
    </AccountSurface>
  );
}

function Certificate({
  certificate,
  companyId,
  canEdit,
}: {
  certificate: TaxExemptionCertificate;
  companyId: string;
  canEdit: boolean;
}) {
  const t = useTranslations("company.tax");
  const locale = useLocale();
  const { pending, run } = useCompanyAction();
  const { id, certificate_number: number, expires_at } = certificate;
  const state = certificateState(certificate);

  const details = [
    certificate.tax_exemption_reason_name,
    placeName(certificate, locale) ?? t("everywhere"),
    // The date as the store wrote it, in its own time zone.
    expires_at &&
      t("until", {
        date: formatDate(expires_at.slice(0, 10), "", locale, "UTC"),
      }),
  ].filter(Boolean);

  return (
    <li className="flex flex-col items-start gap-4 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:justify-between">
      <div className="min-w-0">
        <p className="text-body font-light break-all text-foreground">
          {number}
        </p>
        <p className="mt-1 text-body font-light text-muted-foreground">
          {details.join(" · ")}
        </p>
        <AccountPill className="mt-3">{t(`states.${state}.label`)}</AccountPill>
        <p className="mt-2 text-body font-light text-muted-foreground">
          {t(`states.${state}.description`)}
        </p>
        {certificate.document_url && canEdit && (
          <a
            href={`/api/companies/${companyId}/certificates/${id}`}
            className={`${accountTextLinkClassName} mt-3`}
            aria-label={t("downloadNamed", {
              name: certificate.document_filename ?? number,
            })}
          >
            {certificate.document_filename ?? t("download")}
          </a>
        )}
      </div>
      {canEdit && certificate.withdrawable && (
        <ConfirmButton
          label={t("withdrawNamed", { number })}
          title={t("withdrawTitle", { number })}
          description={t("withdrawDescription")}
          confirmLabel={t("withdraw")}
          disabled={pending}
          onConfirm={() =>
            run(() => withdrawExemptionCertificate(companyId, id), {
              onSuccess: () => {
                toast.success(t("withdrawn", { number }));
              },
            })
          }
        >
          {t("withdraw")}
        </ConfirmButton>
      )}
    </li>
  );
}

/** Where a certificate holds, or null for one that holds everywhere. */
function placeName(
  {
    country_code,
    state_code,
  }: Pick<TaxExemptionCertificate, "country_code" | "state_code">,
  locale: string,
): string | null {
  const country =
    country_code &&
    new Intl.DisplayNames(locale, { type: "region" }).of(country_code);
  return [state_code, country].filter(Boolean).join(", ") || null;
}
