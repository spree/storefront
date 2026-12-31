import { beforeEach, describe, expect, it, vi } from "vitest";

const { list, getAccessToken } = vi.hoisted(() => ({
  list: vi.fn(),
  getAccessToken: vi.fn(),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  getClient: () => ({ products: { list } }),
  getAccessToken,
  getLocaleOptions: async () => ({ locale: "en", country: "US" }),
  isJwtExpired: (token: string) => token === "expired",
}));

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

    await getCartQuantityRules(cartOf("variant_a"));

    expect(list.mock.calls[0][1]).not.toHaveProperty("token");
  });

  it("splits a cart larger than one lookup takes", async () => {
    list.mockResolvedValue({ data: [] });
    const ids = Array.from({ length: 130 }, (_, index) => `variant_${index}`);

    await getCartQuantityRules(cartOf(...ids));

    expect(list.mock.calls.map(([params]) => params.ids.length)).toEqual([
      100, 30,
    ]);
  });

  it("asks for the cart's company, and has no rules once Spree refuses it", async () => {
    const cart = { ...(cartOf("variant_a") as object), company_id: "comp_1" };
    list.mockResolvedValue({
      data: [{ default_variant: variant("variant_a", 48, 24) }],
    });
    expect(await getCartQuantityRules(cart as never)).toEqual({
      variant_a: { minimum: 48, multiple: 24 },
    });
    expect(list.mock.calls[0][1]).toMatchObject({
      token: "jwt",
      company: "comp_1",
    });

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    list.mockRejectedValue(new Error("company_not_permitted"));
    expect(await getCartQuantityRules(cart as never)).toEqual({});
    expect(list).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it("asks nothing for an empty cart", async () => {
    expect(await getCartQuantityRules(null)).toEqual({});
    expect(list).not.toHaveBeenCalled();
  });

  it("leaves the cart usable when the lookup fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    list.mockRejectedValue(new Error("Outage"));

    expect(await getCartQuantityRules(cartOf("variant_a"))).toEqual({});
    log.mockRestore();
  });

  it("does not hold the cart back when the lookup stalls", async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    list.mockReturnValue(new Promise(() => {}));

    const rules = getCartQuantityRules(cartOf("variant_a"));
    await vi.advanceTimersByTimeAsync(3_000);

    expect(await rules).toEqual({});
    log.mockRestore();
    vi.useRealTimers();
  });
});
