import type { Cart, CustomFieldDefinition } from "@spree/sdk";

export type CustomFieldType = CustomFieldDefinition["field_type"];

/** A value as the cart is sent it. Blank removes the value. */
export type CustomFieldValue = string | boolean | string[];

export interface CustomFieldEntry {
  /** The field's `full_key`. */
  key: string;
  value: CustomFieldValue;
}

/** The order fields a shopper fills in at checkout, and what the cart holds for them. */
export interface CheckoutOrderFields {
  definitions: CustomFieldDefinition[];
  /** Saved values by `full_key`. */
  values: Record<string, CustomFieldValue>;
  /**
   * The fields or their saved values could not be read. Checkout cannot tell
   * whether anything is required, so it says so and offers to try again
   * rather than showing no fields.
   */
  failed: boolean;
}

type Requirement = Cart["requirements"][number];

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

/**
 * Whether a requirement is about a custom field: a required one left empty, or
 * a value the store's own rule refuses. It then names the field by its
 * `full_key`, and only those hold a dot. The code cannot tell, as each rule may
 * have its own.
 */
export function isCustomFieldRequirement(requirement: Requirement): boolean {
  return requirement.field.includes(".");
}

/**
 * Whether a custom field still needs the shopper: a value, or another one.
 * Wallet buttons charge straight from the sheet, before the checkout form is
 * seen, so they stay hidden until then — otherwise the payment is taken and
 * completion then refuses the order.
 */
export function awaitsShopperFields(cart: Pick<Cart, "requirements">): boolean {
  return (cart.requirements ?? []).some(isCustomFieldRequirement);
}

/**
 * Whether a requirement is the payment itself, which only paying clears. Other
 * requirements the server files under the `payment` step — required order
 * fields among them — have to be met before the card is charged.
 */
export function isPaymentRequirement(requirement: Requirement): boolean {
  return requirement.field === "payment";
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
