import type { CustomField } from "@spree/sdk";

/** Custom field types whose value is plain text. */
const TEXT_FIELD_TYPES = new Set<string>(["short_text", "long_text"]);

/**
 * The text of the custom field named `name` in any namespace (`custom.name`,
 * `details.name`), preferring `custom.name`. Null unless the value is
 * non-blank plain text.
 */
export function customFieldText(
  fields:
    | readonly Pick<CustomField, "key" | "field_type" | "value">[]
    | undefined,
  name: string,
): string | null {
  const matches = (fields ?? []).flatMap((field) => {
    const value =
      field.key.split(".").pop() === name &&
      TEXT_FIELD_TYPES.has(field.field_type) &&
      typeof field.value === "string"
        ? field.value.trim()
        : "";
    return value ? [{ key: field.key, value }] : [];
  });
  return (
    (matches.find(({ key }) => key === `custom.${name}`) ?? matches[0])
      ?.value ?? null
  );
}
