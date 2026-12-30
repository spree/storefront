import type { Company } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import type { CompanyDetails, CompanyRefusal } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  type EnteredCompany,
  getCompanyFields,
  registerCompany,
} from "@/lib/data/companies";
import { useCompanyAction } from "./useCompanyAction";

/**
 * What a store asks about a company, and registering it. Render the inputs
 * with `<CompanyFields>`.
 *
 * @param customFields the company fields the store asks for.
 * @param entered what the customer has entered before.
 */
export function useCompanyForm(
  customFields: ShopperFields,
  entered?: EnteredCompany | null,
) {
  const t = useTranslations("customFields");
  const [name, setName] = useState(entered?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const customFieldsForm = useCustomFieldsForm(
    customFields,
    getCompanyFields,
    entered?.values,
  );
  const { pending, run } = useCompanyAction();

  return {
    name,
    setName,
    customFieldsForm,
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
      return { name: name.trim(), customFields: entries };
    },

    /** Registers the company for the signed-in customer. A refusal shows. */
    submit: (
      details: CompanyDetails,
      {
        onRegistered,
        onRefused,
      }: {
        onRegistered: (company: Company) => void;
        onRefused?: (reason: CompanyRefusal) => void;
      },
    ): void =>
      run(
        async () => {
          const result = await registerCompany(details);
          if (!result.success) customFieldsForm.refuse(result);
          return result;
        },
        {
          onSuccess: onRegistered,
          onRefused: (message, reason) => {
            setError(message);
            onRefused?.(reason);
          },
        },
      ),
  };
}

export type CompanyFormState = ReturnType<typeof useCompanyForm>;
