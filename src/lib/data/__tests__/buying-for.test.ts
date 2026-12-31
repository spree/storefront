import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  channel: vi.fn(),
  memberships: vi.fn(),
  companies: vi.fn(),
  getCart: vi.fn(),
  lookUpCart: vi.fn(),
  token: vi.fn(),
  setBuyingCompany: vi.fn(),
  setBuyingNote: vi.fn(),
  followCart: vi.fn(),
  isCompanyRefused: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getAccessToken: mocks.token,
  getCartOptions: async () => ({ spreeToken: "guest", token: "old" }),
  getClient: () => ({
    carts: { update: mocks.update },
    channel: { get: mocks.channel },
  }),
  setBuyingCompany: mocks.setBuyingCompany,
  setBuyingNote: mocks.setBuyingNote,
  requireCartId: async (id: string) => id,
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "new" }),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("../cart", () => ({
  getCart: mocks.getCart,
  lookUpCart: mocks.lookUpCart,
}));
vi.mock("../buying-company", () => ({
  followCart: mocks.followCart,
  isCompanyRefused: mocks.isCompanyRefused,
}));
vi.mock("../company-access", () => ({ renewAfterApproval: vi.fn() }));
vi.mock("../companies", () => ({
  getCompanyMemberships: mocks.memberships,
  getActableCompanies: mocks.companies,
}));

vi.mock("../quantity-rules", () => ({
  getCartQuantityRules: async (cart: { id: string }) => ({
    [`variant_of_${cart.id}`]: { minimum: 48, multiple: 24 },
  }),
}));

import { chooseCompany, getBuyingChoices, setCartCompany } from "../buying-for";

const acme = {
  id: "comp_1",
  name: "Acme",
  status: "active",
  ancestors: [],
  parent_id: null,
  permissions: ["write_company_carts"],
};
const cafe = { ...acme, id: "comp_2", name: "Cafe" };
const refuse = (status: number, details?: Record<string, string[]>) =>
  mocks.update.mockRejectedValue(
    new SpreeError(
      { error: { code: "refused", message: "Refused", details } },
      status,
    ),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.token.mockResolvedValue("jwt");
});

describe("getBuyingChoices", () => {
  it("asks nothing for a guest and no more than needed without a company", async () => {
    mocks.token.mockResolvedValue(undefined);
    expect(await getBuyingChoices()).toBeNull();
    expect(mocks.memberships).not.toHaveBeenCalled();

    mocks.token.mockResolvedValue("jwt");
    mocks.memberships.mockResolvedValue({ success: true, data: [] });
    expect(await getBuyingChoices()).toMatchObject({ companies: [] });
    expect(mocks.companies).not.toHaveBeenCalled();
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it("offers a personal purchase unless the channel needs a company", async () => {
    mocks.memberships.mockResolvedValue({
      success: true,
      data: [{ company_id: "comp_1" }, { company_id: "comp_2" }],
    });
    mocks.companies.mockResolvedValue({ success: true, data: [acme, cafe] });
    mocks.channel.mockResolvedValue({ storefront_access: "public" });
    expect((await getBuyingChoices())?.personal).toBe(true);
    mocks.channel.mockResolvedValue({ storefront_access: "company_required" });
    expect((await getBuyingChoices())?.personal).toBe(false);
  });
});

describe("setCartCompany", () => {
  it("drops the last buyer's purchase order number with the change", async () => {
    mocks.update.mockResolvedValue({ id: "cart_1" });

    expect(await setCartCompany("cart_1", "comp_2")).toEqual({
      success: true,
      cart: { id: "cart_1" },
      quantityRules: { variant_of_cart_1: { minimum: 48, multiple: 24 } },
    });
    expect(mocks.update).toHaveBeenCalledWith(
      "cart_1",
      { company_id: "comp_2", po_number: null },
      { spreeToken: "guest", token: "new" },
    );
    // The pages follow the cart.
    expect(mocks.followCart).toHaveBeenCalledWith({ id: "cart_1" });
  });

  it("tells a company out of reach from any other refusal", async () => {
    refuse(422, { company: ["is invalid"] });
    expect(await setCartCompany("cart_1", "comp_2")).toMatchObject({
      unavailable: true,
    });
    refuse(422);
    expect(await setCartCompany("cart_1", "comp_2")).toEqual({
      success: false,
      unavailable: false,
      error: "Refused",
    });
  });

  it("does not blame the company when it is the cart that is gone", async () => {
    refuse(404);
    mocks.getCart.mockResolvedValue({ id: "cart_1" });
    expect(await setCartCompany("cart_1", "comp_2")).toMatchObject({
      unavailable: true,
    });
    mocks.getCart.mockResolvedValue(null);
    expect(await setCartCompany("cart_1", "comp_2")).toMatchObject({
      unavailable: false,
    });
  });
});

describe("chooseCompany", () => {
  beforeEach(() =>
    mocks.lookUpCart.mockResolvedValue({ success: true, cart: null }),
  );

  it("goes to a cart the page did not know of", async () => {
    mocks.lookUpCart.mockResolvedValue({
      success: true,
      cart: { id: "cart_1" },
    });
    mocks.update.mockResolvedValue({ id: "cart_1", company_id: "comp_2" });
    expect(await chooseCompany("comp_2")).toMatchObject({
      success: true,
      cart: { id: "cart_1", company_id: "comp_2" },
    });
    expect(mocks.setBuyingCompany).not.toHaveBeenCalled();
  });

  it("changes nothing when the cart could not be read", async () => {
    mocks.lookUpCart.mockResolvedValue({ success: false, error: "Outage" });
    expect(await chooseCompany("comp_2")).toMatchObject({
      success: false,
      unavailable: false,
    });
    expect(mocks.setBuyingCompany).not.toHaveBeenCalled();
  });

  it("remembers the company for the next cart, or none", async () => {
    mocks.isCompanyRefused.mockResolvedValue(false);
    expect(await chooseCompany("comp_1")).toEqual({
      success: true,
      cart: null,
    });
    expect(mocks.setBuyingCompany).toHaveBeenLastCalledWith({
      id: "comp_1",
      refused: false,
    });
    await chooseCompany(null);
    expect(mocks.setBuyingCompany).toHaveBeenLastCalledWith(null);
  });

  it("keeps what was chosen before when Spree refuses the new one", async () => {
    mocks.isCompanyRefused.mockResolvedValue(true);
    expect(await chooseCompany("comp_1")).toMatchObject({ unavailable: true });
    mocks.token.mockResolvedValue(undefined);
    expect(await chooseCompany("comp_1")).toMatchObject({ unavailable: true });
    expect(mocks.setBuyingCompany).not.toHaveBeenCalled();
  });
});
