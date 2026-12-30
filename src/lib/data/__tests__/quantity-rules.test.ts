import { beforeEach, describe, expect, it, vi } from "vitest";

const { list, getAccessToken, memberships } = vi.hoisted(() => ({
  memberships: vi.fn(),
  list: vi.fn(),
  getAccessToken: vi.fn(),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  cacheTagSuffix: () => "",
  getClientForSurface: () => ({ products: { list } }),
  getAccessToken,
  getLocaleOptions: async () => ({ locale: "en", country: "US" }),
  isJwtExpired: (token: string) => token === "expired",
}));

vi.mock("../companies", () => ({ getCompanyMemberships: memberships }));

import { getCartQuantityRules } from "@/lib/data/quantity-rules";

const variant = (id: string, minimum: number, multiple: number) => ({
  id,
  minimum_order_quantity: minimum,
  order_multiple: multiple,
});

function cartOf(...variantIds: string[]) {
  return {
    items: variantIds.map((variant_id) => ({ variant_id })),
  } as never;
}

describe("getCartQuantityRules", () => {
  beforeEach(() => {
    list.mockReset();
    getAccessToken.mockReset().mockResolvedValue("jwt");
  });

  it("asks once for all lines, as the customer", async () => {
    list.mockResolvedValue({
      data: [
        {
          default_variant: variant("variant_a", 48, 24),
          variants: [
            variant("variant_a", 48, 24),
            variant("variant_other", 6, 6),
          ],
        },
        { default_variant: variant("variant_b", 1, 1) },
      ],
    });

    const rules = await getCartQuantityRules(
      cartOf("variant_b", "variant_a", "variant_a"),
      "dtc",
    );

    // Only what the cart holds and what is restricted.
    expect(rules).toEqual({ variant_a: { minimum: 48, multiple: 24 } });
    expect(list).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ ids: ["variant_a", "variant_b"] }),
      expect.objectContaining({ token: "jwt" }),
    );
  });

  it("asks as a guest once the session has expired", async () => {
    getAccessToken.mockResolvedValue("expired");
    list.mockResolvedValue({ data: [] });

    await getCartQuantityRules(cartOf("variant_a"), "dtc");

    expect(list.mock.calls[0][1]).not.toHaveProperty("token");
  });

  it("splits a cart larger than one lookup takes", async () => {
    list.mockResolvedValue({ data: [] });
    const ids = Array.from({ length: 130 }, (_, index) => `variant_${index}`);

    await getCartQuantityRules(cartOf(...ids), "dtc");

    expect(list.mock.calls.map(([params]) => params.ids.length)).toEqual([
      100, 30,
    ]);
  });

  it("has a company's rules only while it is the customer's only one", async () => {
    const own = (id: string) => ({
      company: {
        id,
        name: id,
        status: "active",
        ancestors: [],
        permissions: ["write_company_carts"],
      },
    });
    list.mockResolvedValue({
      data: [{ default_variant: variant("variant_a", 48, 24) }],
    });
    const cart = { ...(cartOf("variant_a") as object), company_id: "comp_1" };

    memberships.mockResolvedValue({ success: true, data: [own("comp_1")] });
    expect(await getCartQuantityRules(cart as never, "dtc")).toEqual({
      variant_a: { minimum: 48, multiple: 24 },
    });

    // Spree then answers for no company, whose terms are not this one's.
    memberships.mockResolvedValue({
      success: true,
      data: [own("comp_1"), own("comp_2")],
    });
    expect(await getCartQuantityRules(cart as never, "dtc")).toEqual({});
  });

  it("asks nothing for an empty cart", async () => {
    expect(await getCartQuantityRules(null, "dtc")).toEqual({});
    expect(list).not.toHaveBeenCalled();
  });

  it("leaves the cart usable when the lookup fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    list.mockRejectedValue(new Error("Outage"));

    expect(await getCartQuantityRules(cartOf("variant_a"), "dtc")).toEqual({});
    log.mockRestore();
  });

  it("does not hold the cart back when the lookup stalls", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    list.mockReturnValue(new Promise(() => {}));

    const rules = getCartQuantityRules(cartOf("variant_a"), "dtc");
    await vi.advanceTimersByTimeAsync(3_000);

    expect(await rules).toEqual({});
    log.mockRestore();
    vi.useRealTimers();
  });
});
