"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import {
  AccountField,
  AccountMessage,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { Button } from "@/components/ui/button";
import { Building2 } from "@/components/ui/icons";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import { companyPath } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import { getCompanyFields, registerCompany } from "@/lib/data/companies";
import { useCompanyAction } from "./useCompanyAction";

interface RegisterCompanyProps {
  basePath: string;
  /** The country in the URL. */
  country: string;
  /** The company fields the store asks for. */
  customFields: ShopperFields;
}

/** Registers the customer's company and opens its page. */
export function RegisterCompany({
  basePath,
  country,
  customFields,
}: RegisterCompanyProps) {
  const t = useTranslations("company.register");
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const customFieldsForm = useCustomFieldsForm(customFields, getCompanyFields);
  const { pending, run } = useCompanyAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const entries = customFieldsForm.collect();
    if (!entries) return;

    run(
      async () => {
        const result = await registerCompany({
          name: name.trim(),
          customFields: entries,
        });
        if (!result.success) customFieldsForm.refuse(result);
        return result;
      },
      {
        onSuccess: (company) =>
          // Tells the page to speak of the email Spree has just sent.
          router.push(`${companyPath(basePath, company.id)}?registered=1`),
        onRefused: setError,
      },
    );
  };

  return (
    <AccountSurface>
      <AccountSectionHeader
        as="h1"
        title={t("title")}
        description={t("description")}
      />
      <form onSubmit={handleSubmit} className="mt-6 max-w-xl space-y-5">
        {error && (
          <AccountMessage role="alert" tone="error">
            {error}
          </AccountMessage>
        )}
        <AccountField
          type="text"
          id="company-name"
          autoComplete="organization"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={pending}
          label={t("name")}
          leadingIcon={<Building2 aria-hidden="true" className="h-4 w-4" />}
        />
        <CustomFields
          form={customFieldsForm}
          country={country}
          disabled={pending}
        />
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? t("submitting") : t("submit")}
        </Button>
      </form>
    </AccountSurface>
  );
}
