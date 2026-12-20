import { beforeEach, describe, expect, it, vi } from "vitest";
import { testContext } from "../test/context";
import {
  createAddress,
  deleteAddress,
  getAddress,
  listAddresses,
  updateAddress,
} from "./index";

const client = {
  customer: {
    addresses: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
};
const addresses = client.customer.addresses;
const options = { token: "jwt" };

describe("customer addresses", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("reads the address book with the customer's JWT", async () => {
    addresses.list.mockResolvedValue({ data: [] });
    addresses.get.mockResolvedValue({ id: "addr_1" });
    const context = testContext(client, { token: "jwt" });

    await expect(listAddresses(context)).resolves.toEqual({ data: [] });
    await expect(getAddress(context, "addr_1")).resolves.toEqual({
      id: "addr_1",
    });

    expect(addresses.list).toHaveBeenCalledWith(undefined, options);
    expect(addresses.get).toHaveBeenCalledWith("addr_1", options);
  });

  it("creates, updates and deletes addresses", async () => {
    const context = testContext(client, { token: "jwt" });
    const address = { first_name: "Ada" } as never;

    await createAddress(context, address);
    await updateAddress(context, "addr_1", address);
    await deleteAddress(context, "addr_1");

    expect(addresses.create).toHaveBeenCalledWith(address, options);
    expect(addresses.update).toHaveBeenCalledWith("addr_1", address, options);
    expect(addresses.delete).toHaveBeenCalledWith("addr_1", options);
  });

  it("sends the buyer's IP address when there is one", async () => {
    addresses.list.mockResolvedValue({ data: [] });

    await listAddresses(
      testContext(client, { token: "jwt", buyerIp: "1.2.3.4" }),
    );

    expect(addresses.list).toHaveBeenCalledWith(undefined, {
      token: "jwt",
      buyerIp: "1.2.3.4",
    });
  });
});
