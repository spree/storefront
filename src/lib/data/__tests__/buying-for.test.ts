import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  channel: vi.fn(),
  memberships: vi.fn(),
  standing: vi.fn(),
  getCart: vi.fn(),
  token: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  cacheTagSuffix: () => "",
  getAccessToken: mocks.token,
  getCartOptions: async () => ({ spreeToken: "guest", token: "old" }),
  getClientForSurface: () => ({
    carts: { update: mocks.update },
    channel: { get: mocks.channel },
  }),
  requireCartId: async (_surface: string, id: string) => id,
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "new" }),
}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("../cart", () => ({ getCart: mocks.getCart }));
vi.mock("../checkout", () => ({ resolveSurfaceForCart: async () => "dtc" }));
vi.mock("../companies", () => ({
  getCompanyMemberships: mocks.memberships,
  getCompanyStanding: mocks.standing,
}));

vi.mock("../quantity-rules", () => ({
  getCartQuantityRules: async (cart: { id: string }) => ({
    [`variant_of_${cart.id}`]: { minimum: 48, multiple: 24 },
  }),
}));

import { getBuyingChoices, setCartCompany } from "../buying-for";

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
    expect(mocks.standing).not.toHaveBeenCalled();
    expect(mocks.channel).not.toHaveBeenCalled();
  });

  it("offers a personal purchase unless the channel needs a company", async () => {
    mocks.memberships.mockResolvedValue({ success: true, data: [{}, {}] });
    mocks.standing.mockResolvedValue({
      success: true,
      data: {
        companies: [acme, cafe],
        memberships: [{ company_id: "comp_1" }, { company_id: "comp_2" }],
      },
    });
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
