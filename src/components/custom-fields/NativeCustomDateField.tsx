import type { ReactNode } from "react";
import { checkoutFieldClassName } from "@/components/checkout/CheckoutSection";
import type { CustomDateFieldProps } from "@/components/custom-fields/CustomDateField";
import { Input } from "@/components/ui/input";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/custom-fields";

/**
 * The browser's own date input, for when the date picker's code fails to
 * download: a required date must still have an input.
 */
export function NativeCustomDateField({
  definition,
  value,
  country: _country,
  onChange,
  onCommit: _onCommit,
  ...props
}: CustomDateFieldProps): ReactNode {
  const { required, min, max } = definition.validations;
  const isDateTime = definition.field_type === "date_time";
  return (
    <Input
      {...props}
      className={checkoutFieldClassName}
      type={isDateTime ? "datetime-local" : "date"}
      value={isDateTime && value ? toDateTimeLocal(value) : value}
      onChange={(e) =>
        onChange(
          isDateTime ? fromDateTimeLocal(e.target.value) : e.target.value,
        )
      }
      required={required}
      min={isDateTime ? undefined : (min ?? undefined)}
      max={isDateTime ? undefined : (max ?? undefined)}
    />
  );
}
