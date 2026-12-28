"use client";

import type { CustomField } from "@spree/sdk";
import { useLocale } from "next-intl";
import { type ReactNode, useSyncExternalStore } from "react";
import { formatDate, formatDateTime } from "@/lib/utils/format";

const subscribeNever = () => () => {};

/** An order's custom fields, such as a gift message or a delivery date. */
export function OrderCustomFields({
  fields,
}: {
  fields: CustomField[];
}): ReactNode {
  return (
    <dl className="space-y-4">
      {fields.map((field) => (
        <div
          key={`${field.key}:${field.display_value}`}
          className="space-y-1 text-body font-light"
        >
          <dt className="text-muted-foreground">{field.label}</dt>
          <dd className="whitespace-pre-wrap text-foreground wrap-anywhere">
            <FieldValue field={field} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function FieldValue({ field }: { field: CustomField }): ReactNode {
  const locale = useLocale();
  // The shopper picked the time in their own zone, which the server does not
  // know, so a date-time waits for the browser.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  if (field.field_type === "date") {
    return formatDate(field.display_value, "", locale, "UTC");
  }
  if (field.field_type === "date_time") {
    return hydrated ? formatDateTime(field.display_value, locale) : "\u00a0";
  }
  return field.display_value;
}
