"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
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

  if (fields.stale) return <StaleFields onShow={form.reload} />;
  const unavailable = (fields.failed || form.rereadFailed) && (
    <CustomFieldsUnavailable message={t("loadFailed")} onRetry={form.reload} />
  );
  if (fields.failed || fields.definitions.length === 0)
    return unavailable || null;

  return (
    <>
      {unavailable}
      <div
        ref={containerRef}
        className="space-y-5"
        onInvalidCapture={form.onInvalid}
      >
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
    </>
  );
}

/** Stands in for fields the server could not read for this session, and reads them. */
function StaleFields({ onShow }: { onShow: () => Promise<void> }): ReactNode {
  const asked = useRef(false);
  // Only a Server Action can renew the session, and no event of the shopper's
  // leads here: the page arrives without the fields.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void onShow();
  });
  return <div className="h-12 border border-border bg-muted" />;
}

function clearErrorsOf(form: CustomFieldsForm, key: string): void {
  if (form.errors[key]) form.clearErrors(key);
}
