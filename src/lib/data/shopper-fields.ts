import type { Client, CustomField, CustomFieldDefinition } from "@spree/sdk";
import { type RequestOptions, SpreeError } from "@spree/sdk";
import {
  type CustomFieldEntry,
  isFillableField,
  type ShopperFields,
  toFieldValue,
} from "@/lib/custom-fields";
import { isSignInRequired } from "@/lib/data/storefront-access";
import { getAccessToken, isAuthError, withAuthRefresh } from "@/lib/spree";

/**
 * The custom fields of a resource that shoppers fill in, in the store's order.
 * Read as the customer where the store requires sign-in, which refuses guests;
 * a form open for longer than the session lasts renews it.
 */
export async function listFillableFields(
  client: Client,
  resourceType: "order" | "customer" | "company",
  options: RequestOptions,
): Promise<CustomFieldDefinition[]> {
  if ((await isSignInRequired()) && (await getAccessToken())) {
    return withAuthRefresh((auth) =>
      readFillableFields(client, resourceType, { ...options, ...auth }),
    );
  }
  return readFillableFields(client, resourceType, options);
}

async function readFillableFields(
  client: Client,
  resourceType: "order" | "customer" | "company",
  options: RequestOptions,
): Promise<CustomFieldDefinition[]> {
  const all: CustomFieldDefinition[] = [];
  // Every page, so a required field past the first is still asked for.
  for (let page = 1; ; page++) {
    const response = await client.customFieldDefinitions.list(
      { resource_type_eq: resourceType, limit: 100, page },
      options,
    );
    all.push(...response.data);
    if (response.data.length === 0 || page >= (response.meta?.pages ?? 1))
      break;
  }
  return all.filter(isFillableField);
}

/**
 * Whether the fields could not be read because the store requires sign-in and
 * nobody is signed in. Trying again would not help; Spree names a required
 * field when it refuses what was sent without it.
 */
export async function areFieldsKeptFromGuest(error: unknown): Promise<boolean> {
  return (
    isAuthError(error) &&
    !(await getAccessToken()) &&
    (await isSignInRequired())
  );
}

/** What is saved for each field, by `full_key`, as its input holds it. */
export function savedFieldValues(
  definitions: CustomFieldDefinition[],
  saved: Pick<CustomField, "key" | "value">[] = [],
): ShopperFields["values"] {
  const values: ShopperFields["values"] = {};
  for (const definition of definitions) {
    const field = saved.find((entry) => entry.key === definition.full_key);
    if (field)
      values[definition.full_key] = toFieldValue(definition, field.value);
  }
  return values;
}

const CUSTOM_FIELD_ERROR_PREFIX = "custom_fields.";
// A refusal the server can only place by the entry's position in the request,
// such as a key that names no field shoppers can fill in.
const CUSTOM_FIELD_INDEX_ERROR = /^custom_fields\[(\d+)\]\.(.+)$/;

/** What a refused write says of the fields it sent. */
export interface CustomFieldErrors {
  /** Messages by `full_key`, each to show beside its input. */
  fieldErrors: Record<string, string[]>;
  /** A key sent names no field shoppers can fill in any more: the store
   * changed its fields since the form read them. */
  fieldsChanged: boolean;
}

/**
 * @param entries the fields sent.
 * @param within where the request holds them, such as `company.`.
 */
export function customFieldErrors(
  error: unknown,
  entries: CustomFieldEntry[],
  within = "",
): CustomFieldErrors {
  const fieldErrors: Record<string, string[]> = {};
  let fieldsChanged = false;
  if (!(error instanceof SpreeError) || !error.details) {
    return { fieldErrors, fieldsChanged };
  }

  for (const [fullPath, messages] of Object.entries(error.details)) {
    if (!fullPath.startsWith(within)) continue;
    const path = fullPath.slice(within.length);
    let key: string | undefined;
    if (path.startsWith(CUSTOM_FIELD_ERROR_PREFIX)) {
      key = path.slice(CUSTOM_FIELD_ERROR_PREFIX.length);
    } else {
      const match = CUSTOM_FIELD_INDEX_ERROR.exec(path);
      if (!match) continue;
      key = entries[Number(match[1])]?.key;
      if (match[2] === "key") fieldsChanged = true;
    }
    if (!key) continue;
    fieldErrors[key] = [
      ...(fieldErrors[key] ?? []),
      ...messages.map((message) =>
        typeof message === "string" ? message : message.message,
      ),
    ];
  }
  return { fieldErrors, fieldsChanged };
}
