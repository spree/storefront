import type { CustomField, CustomFieldDefinition } from "@spree/sdk";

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

export type CustomFieldType = CustomFieldDefinition["field_type"];

/** A value as the API is sent it. Blank removes the value. */
export type CustomFieldValue = string | boolean | string[];

export interface CustomFieldEntry {
  /** The field's `full_key`. */
  key: string;
  value: CustomFieldValue;
}

/** The fields of one form a shopper fills in, and the values saved for them. */
export interface ShopperFields {
  definitions: CustomFieldDefinition[];
  /** Saved values by `full_key`. */
  values: Record<string, CustomFieldValue>;
  /**
   * The fields or their saved values could not be read. The form cannot
   * tell whether anything is required, so it says so and offers to try again
   * rather than showing no fields.
   */
  failed: boolean;
  /**
   * With `failed`: the server read them for a session that had expired or was
   * another customer's. The form reads them again by itself.
   */
  stale?: boolean;
  /** Whose saved values these are, when a customer's were read. */
  customerId?: string;
}

// JSON and rich text are never shopper-writable; anything newer than this
// storefront is left out rather than rendered as the wrong input.
const FILLABLE_TYPES = new Set<CustomFieldType>([
  "short_text",
  "long_text",
  "number",
  "boolean",
  "date",
  "date_time",
  "choice",
]);

export function isFillableField(definition: CustomFieldDefinition): boolean {
  return FILLABLE_TYPES.has(definition.field_type);
}

/** A value the API returned, in the shape the field's input holds. */
export function toFieldValue(
  definition: CustomFieldDefinition,
  raw: unknown,
): CustomFieldValue {
  if (definition.field_type === "boolean") {
    return raw === true || raw === "true";
  }
  if (definition.field_type === "choice" && definition.validations.multiple) {
    if (Array.isArray(raw)) return raw.map(String);
    return raw == null || raw === "" ? [] : [String(raw)];
  }
  // A date-time stays the stored instant: this runs on the server, which
  // does not know the shopper's time zone. The input converts it on render.
  if (raw == null) return "";
  return String(raw);
}

/** The field's value as the API takes it. */
export function toApiValue(
  _definition: CustomFieldDefinition,
  value: CustomFieldValue,
): CustomFieldValue {
  if (typeof value === "string") {
    const trimmed = value.trim();
    // Whitespace alone is no answer, so it clears the field instead of
    // filling a required one.
    return trimmed === "" ? "" : value;
  }
  return value;
}

/** Whether a value fills its field in. */
export function isFilled(value: CustomFieldValue | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.length > 0;
  return value.trim() !== "";
}

/** A stable form of a value, to tell whether it differs from what was saved. */
export function valueSignature(value: CustomFieldValue | undefined): string {
  if (value === undefined) return "";
  if (typeof value === "boolean") return String(value);
  // Every blank reads the same, so clearing a field nothing was saved in
  // costs no write.
  if (!isFilled(value)) return "";
  return JSON.stringify(typeof value === "string" ? value.trim() : value);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * A stored instant (UTC ISO 8601) as a `datetime-local` value in the shopper's
 * time zone. Anything unparsable is returned as is.
 */
export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  // A year still being typed can be below 1000; unpadded, the browser reads
  // the value as invalid and clears the field.
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * A `datetime-local` value, read in the shopper's time zone, as a UTC ISO 8601
 * instant — without the offset the server would read it in the store's zone.
 */
export function fromDateTimeLocal(local: string): string {
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? local : date.toISOString();
}
