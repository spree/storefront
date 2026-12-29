"use client";

import type { CustomFieldDefinition } from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import { type FocusEvent, type ReactNode, useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { TimeInput } from "@/components/ui/time-input";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/custom-fields";

export interface CustomDateFieldProps {
  id: string;
  definition: CustomFieldDefinition;
  /** An ISO date, or for a date-time field the stored instant. */
  value: string;
  /** The country in the URL, whose way of writing dates the field follows. */
  country: string;
  disabled?: boolean;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
  /** A change saved when the shopper leaves the field. */
  onChange: (value: string) => void;
  /** A change saved at once. */
  onCommit: (value: string) => void;
  onBlur?: () => void;
}

/** A `date` or `date_time` custom field. Renders in the browser only. */
export function CustomDateField(props: CustomDateFieldProps): ReactNode {
  return props.definition.field_type === "date_time" ? (
    <DateTimeField {...props} />
  ) : (
    <DateField {...props} />
  );
}

function useDatePickerProps({
  definition,
  country,
  onChange: _onChange,
  onCommit: _onCommit,
  onBlur: _onBlur,
  value: _value,
  ...props
}: CustomDateFieldProps) {
  const t = useTranslations("customFields");
  const locale = useLocale();
  return {
    ...props,
    required: definition.validations.required,
    // The language alone would write every English date month first.
    locale: new Intl.Locale(locale).region
      ? locale
      : `${locale}-${country.toUpperCase()}`,
    labels: {
      choose: t("chooseDate", { label: definition.label }),
      previousMonth: t("previousMonth"),
      nextMonth: t("nextMonth"),
    },
  };
}

function DateField(props: CustomDateFieldProps): ReactNode {
  const { min, max } = props.definition.validations;
  return (
    <DatePicker
      {...useDatePickerProps(props)}
      value={props.value || null}
      onValueChange={(next) => props.onCommit(next ?? "")}
      min={typeof min === "string" ? min : undefined}
      max={typeof max === "string" ? max : undefined}
    />
  );
}

/** The day and the time of a stored instant, in the shopper's time zone. */
function toParts(instant: string): {
  date: string | null;
  time: string | null;
} {
  const [date, time] = instant ? toDateTimeLocal(instant).split("T") : [];
  return { date: date || null, time: time || null };
}

/**
 * The value changes once both parts are filled in, or both are empty. With
 * only one, `data-incomplete` tells the form that what the shopper sees is
 * not what it holds.
 */
function DateTimeField(props: CustomDateFieldProps): ReactNode {
  const t = useTranslations("customFields");
  const pickerProps = useDatePickerProps(props);
  const [parts, setParts] = useState(() => toParts(props.value));
  // A value read again replaces what shows. One only partly typed changes no
  // value, so it stays.
  const [shownValue, setShownValue] = useState(props.value);
  if (shownValue !== props.value) {
    setShownValue(props.value);
    setParts(toParts(props.value));
  }

  const update = (
    next: typeof parts,
    report: (value: string) => void,
  ): void => {
    if (next.date && next.time) {
      const instant = fromDateTimeLocal(`${next.date}T${next.time}`);
      // Read back from what is saved: a time the clocks skip in spring is
      // saved as the one an hour later.
      setParts(toParts(instant));
      report(instant);
      return;
    }
    setParts(next);
    if (!next.date && !next.time) report("");
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget)) props.onBlur?.();
  };

  return (
    <div
      className="flex gap-3"
      data-incomplete={!parts.date !== !parts.time || undefined}
      onBlur={handleBlur}
    >
      <div className="min-w-0 flex-1">
        <DatePicker
          {...pickerProps}
          value={parts.date}
          onValueChange={(date) => update({ ...parts, date }, props.onCommit)}
        />
      </div>
      <TimeInput
        aria-label={t("timeFor", { label: props.definition.label })}
        aria-invalid={props["aria-invalid"]}
        aria-describedby={props["aria-describedby"]}
        className="shrink-0"
        locale={pickerProps.locale}
        disabled={props.disabled}
        required={pickerProps.required}
        value={parts.time}
        onValueChange={(time) => update({ ...parts, time }, props.onChange)}
      />
    </div>
  );
}
