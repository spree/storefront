// The address and saved card actions' own work: the renewed JWT, the cache
// tags and the fallbacks. The Store API calls are tested in
// packages/storefront.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { addresses, payment } = vi.hoisted(() => ({
  addresses: {
    listAddresses: vi.fn(),
    createAddress: vi.fn(),
    deleteAddress: vi.fn(),
  },
  payment: { listCreditCards: vi.fn(), deleteCreditCard: vi.fn() },
}));

vi.mock("@spree/storefront/addresses", () => addresses);
vi.mock("@spree/storefront/payment", () => payment);
vi.mock("@/lib/spree", () => ({
  customerContext: (options: { token: string }) => ({ token: options.token }),
  withAuthRefresh: (fn: (options: { token: string }) => unknown) =>
    fn({ token: "fresh-jwt" }),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));

import { updateTag } from "next/cache";
import {
  createAddress,
  deleteAddress,
  getAddresses,
} from "@/lib/data/addresses";
import { deleteCreditCard, getCreditCards } from "@/lib/data/credit-cards";

describe("address and saved card actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("reads with the renewed JWT and falls back to an empty book", async () => {
    addresses.listAddresses.mockResolvedValueOnce({ data: [{ id: "a" }] });
    expect(await getAddresses()).toEqual({ data: [{ id: "a" }] });
    expect(addresses.listAddresses).toHaveBeenCalledWith({
      token: "fresh-jwt",
    });

    addresses.listAddresses.mockRejectedValueOnce(new Error("401"));
    expect(await getAddresses()).toEqual({ data: [] });
  });

  it("invalidates the address book after a change", async () => {
    addresses.createAddress.mockResolvedValue({ id: "a" });

    expect(await createAddress({} as never)).toEqual({
      success: true,
      address: { id: "a" },
    });
    expect(await deleteAddress("a")).toEqual({ success: true });
    expect(updateTag).toHaveBeenCalledWith("addresses");
  });

  it("lists and deletes saved cards", async () => {
    payment.listCreditCards.mockRejectedValueOnce(new Error("401"));
    expect(await getCreditCards()).toEqual({ data: [] });

    expect(await deleteCreditCard("card_1")).toEqual({ success: true });
    expect(payment.deleteCreditCard).toHaveBeenCalledWith(
      { token: "fresh-jwt" },
      "card_1",
    );
    expect(updateTag).toHaveBeenCalledWith("credit-cards");
  });
});
