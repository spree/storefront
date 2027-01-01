"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { AccountField } from "@/components/account/AccountUi";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { Building2 } from "@/components/ui/icons";
import { TaxNumberFields } from "./TaxNumberFields";
import type { CompanyFormState } from "./useCompanyForm";

/** The company's name, its tax number and the fields the store asks about a company. */
export function CompanyFields({
  form,
  country,
  disabled,
  className,
  labelClassName,
}: {
  form: CompanyFormState;
  /** The country in the URL. */
  country: string;
  disabled: boolean;
  /** Classes of the name's input and label. */
  className?: string;
  labelClassName?: string;
}) {
  const t = useTranslations("company.register");
  const id = useId();

  return (
    <>
      <AccountField
        type="text"
        id={id}
        autoComplete="organization"
        required
        // Spaces alone are no name.
        pattern=".*\S.*"
        value={form.name}
        onChange={(event) => form.setName(event.target.value)}
        disabled={disabled}
        label={t("name")}
        className={className}
        labelClassName={labelClassName}
        leadingIcon={<Building2 aria-hidden="true" className="h-4 w-4" />}
      />
      {form.taxNumberKinds.length > 0 && (
        <TaxNumberFields
          kinds={form.taxNumberKinds}
          number={form.taxNumber}
          onChange={form.setTaxNumber}
          error={form.taxNumberError}
          optional
          disabled={disabled}
          className={className}
          labelClassName={labelClassName}
        />
      )}
      <CustomFields
        form={form.customFieldsForm}
        country={country}
        disabled={disabled}
      />
    </>
  );
}
