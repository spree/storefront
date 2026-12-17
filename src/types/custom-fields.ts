// Shopper-filled custom fields, as the Store API serves them.
//
// These mirror `CustomFieldDefinition`, `CustomFieldValidations` and
// `CustomFieldEntryParams` from the next `@spree/sdk` minor, which also adds
// `client.customFieldDefinitions.list()` and `custom_fields` on
// `UpdateCartParams`. 6.0.7 has neither, so checkout reaches the endpoints
// through `client.request`. Switch to the SDK's own types once it ships them.

export type CustomFieldType =
  | "short_text"
  | "long_text"
  | "rich_text"
  | "number"
  | "boolean"
  | "json"
  | "date"
  | "date_time"
  | "choice";

export interface CustomFieldChoice {
  value: string;
  label: string;
}

export interface CustomFieldValidations {
  required: boolean;
  /** Characters for text fields, a value for number fields, an ISO 8601 date or date-time for date fields. */
  min: number | string | null;
  /** Characters for text fields, a value for number fields, an ISO 8601 date or date-time for date fields. */
  max: number | string | null;
  /** For text fields: a pattern the whole value must match. */
  regex: string | null;
  multiple: boolean;
  choices: CustomFieldChoice[];
}

export interface CustomFieldDefinition {
  id: string;
  namespace: string;
  key: string;
  /** The `namespace.key` a value is read and written under. */
  full_key: string;
  label: string;
  field_type: CustomFieldType;
  resource_type: string;
  validations: CustomFieldValidations;
}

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
