import type { Company, TaxIdentifierKind } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import { type CompanyDetails, likelyTaxNumberKind } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import { getCompanyFields, registerCompany } from "@/lib/data/companies";
import type { CompanyDetailErrors } from "@/lib/data/shopper-fields";
import type { TaxNumberState } from "./TaxNumberFields";
import { useCompanyAction } from "./useCompanyAction";

/**
 * What a store asks about a company, and registering it. Render the inputs
 * with `<CompanyFields>`.
 *
 * @param customFields the company fields the store asks for.
 * @param taxNumberKinds the kinds of tax number to offer; none leaves it out.
 * @param country the country in the URL.
 */
export function useCompanyForm(
  customFields: ShopperFields,
  taxNumberKinds: TaxIdentifierKind[],
  country: string,
) {
  const t = useTranslations("customFields");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const customFieldsForm = useCustomFieldsForm(customFields, getCompanyFields);
  const [taxNumber, setTaxNumber] = useState<TaxNumberState>(() => ({
    kind: likelyTaxNumberKind(taxNumberKinds, country),
    value: "",
  }));
  const [taxNumberError, setTaxNumberError] = useState<string | null>(null);
  const { pending, run } = useCompanyAction();

  /** Shows what the store refused beside its inputs. */
  const refuse = (errors: Partial<CompanyDetailErrors>): void => {
    customFieldsForm.refuse(errors);
    setTaxNumberError(errors.taxNumberError ?? null);
  };

  return {
    name,
    setName,
    customFieldsForm,
    taxNumberKinds,
    taxNumber,
    taxNumberError,
    setTaxNumber: (next: TaxNumberState): void => {
      setTaxNumber(next);
      setTaxNumberError(null);
    },
    refuse,
    pending,
    error,

    /** What to register, or null when something is wrong, which shows. */
    collect: (): CompanyDetails | null => {
      setError(null);
      // Without the fields nobody can tell what the store requires.
      if (customFieldsForm.fields.failed) {
        setError(t("loadFailed"));
        return null;
      }
      const entries = customFieldsForm.collect();
      if (!entries || !customFieldsForm.requireAnswers()) return null;
      const value = taxNumber.value.trim();
      return {
        name: name.trim(),
        customFields: entries,
        ...(value && { taxNumber: { kind: taxNumber.kind, value } }),
      };
    },

    /** Registers the company for the signed-in customer. A refusal shows. */
    submit: (
      details: CompanyDetails,
      onRegistered: (company: Company) => void,
    ): void =>
      run(
        async () => {
          const result = await registerCompany(details);
          if (!result.success) refuse(result);
          return result;
        },
        {
          onSuccess: onRegistered,
          onRefused: setError,
        },
      ),
  };
}

export type CompanyFormState = ReturnType<typeof useCompanyForm>;
