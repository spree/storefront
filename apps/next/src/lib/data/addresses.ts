"use server";

import type {
  Address,
  AddressCreateParams,
  AddressUpdateParams,
} from "@spree/sdk";
import * as addresses from "@spree/storefront/addresses";
import { updateTag } from "next/cache";
import { customerContext, withAuthRefresh } from "@/lib/spree";
import { actionResult, withFallback } from "./utils";

export async function getAddresses() {
  return withFallback(
    async () => {
      return withAuthRefresh(async (options) => {
        return addresses.listAddresses(customerContext(options));
      });
    },
    { data: [] } as { data: Address[] },
  );
}

export async function getAddress(id: string) {
  return withFallback(async () => {
    return withAuthRefresh(async (options) => {
      return addresses.getAddress(customerContext(options), id);
    });
  }, null);
}

export async function createAddress(address: AddressCreateParams) {
  return actionResult(async () => {
    const result = await withAuthRefresh(async (options) => {
      return addresses.createAddress(customerContext(options), address);
    });
    updateTag("addresses");
    return { address: result };
  }, "Failed to create address");
}

export async function updateAddress(id: string, address: AddressUpdateParams) {
  return actionResult(async () => {
    const result = await withAuthRefresh(async (options) => {
      return addresses.updateAddress(customerContext(options), id, address);
    });
    updateTag("addresses");
    return { address: result };
  }, "Failed to update address");
}

export async function deleteAddress(id: string) {
  return actionResult(async () => {
    await withAuthRefresh(async (options) => {
      return addresses.deleteAddress(customerContext(options), id);
    });
    updateTag("addresses");
    return {};
  }, "Failed to delete address");
}
