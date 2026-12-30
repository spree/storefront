"use client";

import type { CustomFieldDefinition } from "@spree/sdk";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import { checkoutFieldClassName } from "@/components/checkout/CheckoutSection";
import { NativeCustomDateField } from "@/components/custom-fields/NativeCustomDateField";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { CustomFieldValue } from "@/lib/custom-fields";

// Only a store that asks for a date downloads the calendar. It renders in the
// browser alone, which knows the shopper's time zone.
const CustomDateField = dynamic(
  () =>
    import("@/components/custom-fields/CustomDateField").then(
      (module) => module.CustomDateField,
      () => NativeCustomDateField,
    ),
  {
    ssr: false,
    loading: () => <div className="h-12 border border-border bg-muted" />,
  },
);

interface CustomFieldInputProps {
  definition: CustomFieldDefinition;
  value: CustomFieldValue | undefined;
  errors: string[];
  country: string;
  disabled?: boolean;
  /** Anything typed, before it amounts to a value. */
  onInput: () => void;
  /** A change saved when the shopper leaves the field (typing). */
  onChange: (value: CustomFieldValue) => void;
  /** A change saved at once (a click). */
  onCommit: (value: CustomFieldValue) => void;
  onBlur?: () => void;
}

/** The input for one custom field a shopper fills in, with its label and errors. */
export function CustomFieldInput({
  definition,
  value,
  errors,
  country,
  disabled,
  onInput,
  onChange,
  onCommit,
  onBlur,
}: CustomFieldInputProps): ReactNode {
  const t = useTranslations("customFields");
  // Next.js keeps the page a shopper came from in the document, hidden, and it
  // may ask for the same field.
  const id = useId();
  const errorId = `${id}-errors`;
  const { required, min, max, multiple, choices } = definition.validations;
  const invalid = errors.length > 0;
  // Left out rather than undefined, which would override what a date picker
  // says of its own text.
  const a11y = invalid
    ? { "aria-invalid": true as const, "aria-describedby": errorId }
    : {};
  const label = required
    ? definition.label
    : t("optionalField", { label: definition.label });
  const text = typeof value === "string" ? value : "";

  const errorList = invalid && (
    <div id={errorId} className="mt-2">
      {errors.map((error, index) => (
        <p key={index} className="text-sm font-light text-destructive">
          {error}
        </p>
      ))}
    </div>
  );

  if (definition.field_type === "boolean") {
    return (
      <div>
        <div className="flex items-center gap-3">
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={(checked) => onCommit(checked === true)}
            disabled={disabled}
            // Not `required`, which would keep a form from being sent until
            // the box is ticked: an unticked one is an answer too.
            aria-required={required || undefined}
            {...a11y}
          />
          <Label
            htmlFor={id}
            className="text-sm leading-5 normal-case text-foreground"
          >
            {label}
          </Label>
        </div>
        {errorList}
      </div>
    );
  }

  if (definition.field_type === "choice" && multiple) {
    // A saved choice the store no longer offers has no box to untick, and a
    // write that still names it is refused.
    const chosen = Array.isArray(value)
      ? value.filter((v) => choices.some((choice) => choice.value === v))
      : [];
    return (
      <fieldset {...a11y}>
        <legend className="mb-2 text-sm font-normal text-foreground">
          {label}
        </legend>
        <div className="space-y-3">
          {choices.map((choice) => {
            const choiceId = `${id}-${choice.value}`;
            return (
              <div key={choice.value} className="flex items-center gap-3">
                <Checkbox
                  id={choiceId}
                  checked={chosen.includes(choice.value)}
                  onCheckedChange={(checked) =>
                    onCommit(
                      checked === true
                        ? [...chosen, choice.value]
                        : chosen.filter((v) => v !== choice.value),
                    )
                  }
                  disabled={disabled}
                />
                <Label
                  htmlFor={choiceId}
                  className="text-sm leading-5 normal-case text-foreground"
                >
                  {choice.label || choice.value}
                </Label>
              </div>
            );
          })}
        </div>
        {errorList}
      </fieldset>
    );
  }

  let control: ReactNode;
  switch (definition.field_type) {
    case "choice":
      control = (
        <NativeSelect
          id={id}
          className="w-full [&_select]:text-base [&_select]:leading-5 [&_select]:normal-case"
          value={text}
          onChange={(e) => onCommit(e.target.value)}
          disabled={disabled}
          required={required}
          {...a11y}
        >
          <NativeSelectOption value="">{t("selectOption")}</NativeSelectOption>
          {choices.map((choice) => (
            <NativeSelectOption key={choice.value} value={choice.value}>
              {choice.label || choice.value}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      );
      break;
    case "long_text":
      control = (
        <Textarea
          id={id}
          rows={3}
          className="bg-background px-4 py-3"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          minLength={typeof min === "number" ? min : undefined}
          maxLength={typeof max === "number" ? max : undefined}
          {...a11y}
        />
      );
      break;
    case "date":
    case "date_time":
      control = (
        <CustomDateField
          id={id}
          definition={definition}
          value={text}
          country={country}
          onChange={onChange}
          onCommit={onCommit}
          onBlur={onBlur}
          disabled={disabled}
          {...a11y}
        />
      );
      break;
    default: {
      const inputType = definition.field_type === "number" ? "number" : "text";
      const lengthRules =
        definition.field_type === "short_text"
          ? {
              minLength: typeof min === "number" ? min : undefined,
              maxLength: typeof max === "number" ? max : undefined,
            }
          : {};
      const rangeRules =
        definition.field_type === "number"
          ? { min: min ?? undefined, max: max ?? undefined }
          : {};
      control = (
        <Input
          id={id}
          className={checkoutFieldClassName}
          type={inputType}
          inputMode={inputType === "number" ? "decimal" : undefined}
          step={inputType === "number" ? "any" : undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          {...lengthRules}
          {...rangeRules}
          {...a11y}
        />
      );
    }
  }

  return (
    <div className="space-y-2" onInput={onInput}>
      <Label htmlFor={id}>{label}</Label>
      {control}
      {errorList}
    </div>
  );
}
