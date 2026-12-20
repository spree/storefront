// Checkout's own shapes for the order fields shoppers fill in. The fields
// themselves are the SDK's `CustomFieldDefinition`.

import type { CustomFieldDefinition } from "@spree/sdk";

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
