"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CustomFieldInput } from "@/components/custom-fields/CustomFieldInput";
import { CustomFieldsUnavailable } from "@/components/custom-fields/CustomFieldsUnavailable";
import type { CustomFieldsForm } from "@/hooks/useCustomFieldsForm";

interface CustomFieldsProps {
  form: CustomFieldsForm;
  /** The country in the URL. */
  country: string;
  disabled?: boolean;
}

/** The custom fields of a form that sends them itself. Nothing when the store asks for none. */
export function CustomFields({
  form,
  country,
  disabled,
}: CustomFieldsProps): ReactNode {
  const t = useTranslations("customFields");
  const { fields, values, errors, containerRef } = form;

  if (fields.failed) {
    return (
      <CustomFieldsUnavailable
        message={t("loadFailed")}
        onRetry={form.reload}
      />
    );
  }
  if (fields.definitions.length === 0) return null;

  return (
    <div ref={containerRef} className="space-y-5">
      {fields.definitions.map((definition) => {
        const key = definition.full_key;
        return (
          <CustomFieldInput
            key={definition.id}
            definition={definition}
            value={values[key]}
            errors={errors[key] ?? []}
            country={country}
            disabled={disabled}
            onInput={() => clearErrorsOf(form, key)}
            onChange={(value) => form.setValue(key, value)}
            onCommit={(value) => form.setValue(key, value)}
          />
        );
      })}
    </div>
  );
}

function clearErrorsOf(form: CustomFieldsForm, key: string): void {
  if (form.errors[key]) form.clearErrors(key);
}
