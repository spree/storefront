"use client";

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
import type { EnteredCompany } from "@/lib/data/companies";
import { CompanyBenefits } from "./CompanyBenefits";
import { CompanyFields } from "./CompanyFields";
import { useCompanyForm } from "./useCompanyForm";

interface RegisterCompanyProps {
  basePath: string;
  /** The country in the URL. */
  country: string;
  /** The company fields the store asks for. */
  customFields: ShopperFields;
  /** What the customer entered when they signed up, before they could send it. */
  entered: EnteredCompany | null;
}

/** Registers the customer's company and opens its page. */
export function RegisterCompany({
  basePath,
  country,
  customFields,
  entered,
}: RegisterCompanyProps) {
  const t = useTranslations("company.register");
  const router = useRouter();
  const form = useCompanyForm(customFields, entered);
  const { pending, error } = form;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const details = form.collect();
    if (!details) return;
    form.submit(details, {
      onRegistered: (company) => router.push(companyPath(basePath, company.id)),
    });
  };

  return (
    <AccountSurface>
      <AccountSectionHeader
        as="h1"
        title={t("title")}
        description={entered ? t("enteredDescription") : t("description")}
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
