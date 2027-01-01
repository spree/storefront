"use client";

import type { TaxIdentifierKind } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { AccountField } from "@/components/account/AccountUi";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

/** A tax number as it is typed. */
export interface TaxNumberState {
  /** "" until the buyer picks one. */
  kind: string;
  value: string;
}

/** A company's tax number: which kind it is, and the number. */
export function TaxNumberFields({
  kinds,
  number,
  onChange,
  error,
  optional = false,
  disabled,
  className,
  labelClassName,
}: {
  kinds: TaxIdentifierKind[];
  number: TaxNumberState;
  onChange: (next: TaxNumberState) => void;
  error: string | null;
  /** The form goes without a number too. */
  optional?: boolean;
  disabled: boolean;
  /** Classes of the number's input and the labels. */
  className?: string;
  labelClassName?: string;
}) {
  const t = useTranslations("company.tax");
  const id = useId();
  const required = !optional || number.value.trim() !== "";

  return (
    <div className="grid items-start gap-5 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div>
        <label
          htmlFor={`${id}-kind`}
          className={cn(
            "mb-2 block text-sm font-normal text-foreground",
            labelClassName,
          )}
        >
          {t("numberKind")}
        </label>
        <NativeSelect
          id={`${id}-kind`}
          className="w-full"
          value={number.kind}
          onChange={(event) =>
            onChange({ ...number, kind: event.target.value })
          }
          required={required}
          disabled={disabled}
        >
          <NativeSelectOption value="">{t("chooseKind")}</NativeSelectOption>
          {kinds.map(({ kind, name }) => (
            <NativeSelectOption key={kind} value={kind}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <AccountField
        type="text"
        id={`${id}-value`}
        autoComplete="off"
        spellCheck={false}
        maxLength={64}
        required={!optional}
        // Spaces alone are no number.
        pattern=".*\S.*"
        value={number.value}
        onChange={(event) => onChange({ ...number, value: event.target.value })}
        disabled={disabled}
        label={optional ? t("numberOptional") : t("number")}
        error={error}
        className={className}
        labelClassName={labelClassName}
      />
    </div>
  );
}
