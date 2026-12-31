"use client";

import type { TaxIdentifierKind } from "@spree/sdk";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import {
  AccountMessage,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { companyPath } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import { CompanyBenefits } from "./CompanyBenefits";
import { CompanyFields } from "./CompanyFields";
import { useCompanyForm } from "./useCompanyForm";

interface RegisterCompanyProps {
  basePath: string;
  /** The country in the URL. */
  country: string;
  /** The company fields the store asks for. */
  customFields: ShopperFields;
  /** The kinds of tax number to offer. */
  taxNumberKinds: TaxIdentifierKind[];
}

/** Registers the customer's company and opens its page. */
export function RegisterCompany({
  basePath,
  country,
  customFields,
  taxNumberKinds,
}: RegisterCompanyProps) {
  const t = useTranslations("company.register");
  const router = useRouter();
  const form = useCompanyForm(customFields, taxNumberKinds, country);
  const { pending, error } = form;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const details = form.collect();
    if (!details) return;
    form.submit(details, (company) =>
      router.push(companyPath(basePath, company.id)),
    );
  };

  return (
    <AccountSurface>
      <AccountSectionHeader
        as="h1"
        title={t("title")}
        description={t("description")}
      />
      <div className="mt-6 max-w-xl">
        <CompanyBenefits />
      </div>
      <form onSubmit={handleSubmit} className="mt-8 max-w-xl space-y-5">
        {error && (
          <AccountMessage role="alert" tone="error">
            {error}
          </AccountMessage>
        )}
        <CompanyFields form={form} country={country} disabled={pending} />
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? t("submitting") : t("submit")}
        </Button>
      </form>
    </AccountSurface>
  );
}
