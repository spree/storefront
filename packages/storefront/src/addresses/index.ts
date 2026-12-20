import type {
  Address,
  AddressCreateParams,
  AddressUpdateParams,
} from "@spree/sdk";
import type { StorefrontContext } from "../context";
import { customerOptions } from "../internal/options";

export {
  type AddressFormData,
  addressToFormData,
  emptyAddress,
  formDataToAddress,
  isSameAddress,
  updateAddressField,
} from "./form";

/** The signed-in customer's address book. */
export async function listAddresses(
  context: StorefrontContext,
): Promise<{ data: Address[] }> {
  return context.client.customer.addresses.list(
    undefined,
    customerOptions(context),
  );
}

/** One address from the signed-in customer's address book. */
export async function getAddress(
  context: StorefrontContext,
  id: string,
): Promise<Address> {
  return context.client.customer.addresses.get(id, customerOptions(context));
}

/** Adds an address to the signed-in customer's address book. */
export async function createAddress(
  context: StorefrontContext,
  address: AddressCreateParams,
): Promise<Address> {
  return context.client.customer.addresses.create(
    address,
    customerOptions(context),
  );
}

/** Changes an address in the signed-in customer's address book. */
export async function updateAddress(
  context: StorefrontContext,
  id: string,
  address: AddressUpdateParams,
): Promise<Address> {
  return context.client.customer.addresses.update(
    id,
    address,
    customerOptions(context),
  );
}

/** Removes an address from the signed-in customer's address book. */
export async function deleteAddress(
  context: StorefrontContext,
  id: string,
): Promise<void> {
  await context.client.customer.addresses.delete(id, customerOptions(context));
}
