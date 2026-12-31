import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  token: "jwt" as string | undefined,
  company: undefined as string | undefined,
}));
const { list } = mocks;

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ products: { list: mocks.list } }),
  getAccessToken: async () => mocks.token,
  getBuyingCompanyId: async () => mocks.company,
  getLocaleOptions: async () => ({ locale: "en", country: "US" }),
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "jwt" }),
}));

import { lookUpSkus, searchVariants } from "../quick-order";

const page = (skus: string[], pages = 1) => ({
  data: [
    {
      name: "Tee",
      variants: skus.map((sku) => ({ id: `variant_${sku}`, sku })),
    },
  ],
  meta: { pages },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.token = "jwt";
  mocks.company = undefined;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("lookUpSkus", () => {
  it("answers in order and searches each distinct SKU once", async () => {
    list.mockImplementation(async ({ search }) =>
      page(search === "tee-1" ? ["TEE-10", "TEE-1"] : []),
    );

    const found = await lookUpSkus(["TEE-1", "nope", " tee-1 "]);

    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        search: "tee-1",
        expand: ["variants", "variants.price_breaks"],
      }),
      { token: "jwt", locale: "en", country: "US" },
    );
    expect(found).toMatchObject([
      { found: true, variant: { variantId: "variant_TEE-1" } },
      { found: false, reason: "unknown" },
      { found: true, variant: { variantId: "variant_TEE-1" } },
    ]);
  });

  it("reads further pages before it says an SKU is unknown", async () => {
    list
      .mockResolvedValueOnce(page(["TEE-10"], 2))
      .mockResolvedValueOnce(page(["TEE-1"], 2));
    expect(await lookUpSkus(["TEE-1"])).toMatchObject([{ found: true }]);
  });

  it("asks for a choice when too many products match to read them all", async () => {
    // Another seller's "T" may be on a page that was not read.
    list.mockResolvedValueOnce(page(["T"], 50));
    list.mockResolvedValue(page(["TEE-10"], 50));
    expect(await lookUpSkus(["T"])).toEqual([
      { found: false, reason: "ambiguous" },
    ]);
    expect(list).toHaveBeenCalledTimes(4);
  });

  it("keeps the other SKUs when one search fails", async () => {
    list.mockImplementation(async ({ search }) => {
      if (search === "bad") throw new Error("Outage");
      return page(["TEE-1"]);
    });
    expect(await lookUpSkus(["bad", "TEE-1"])).toMatchObject([
      { found: false, reason: "failed" },
      { found: true },
    ]);
  });
});

describe("searchVariants", () => {
  it("asks nothing for a guest or a single letter", async () => {
    expect(await searchVariants("t")).toEqual([]);
    mocks.token = undefined;
    expect(await searchVariants("tee")).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });
});

describe("for the company the customer chose", () => {
  beforeEach(() => {
    mocks.company = "comp_1";
  });

  it("finds what that company may order", async () => {
    mocks.list.mockResolvedValue(page(["A"]));
    for (const ask of [() => lookUpSkus(["A"]), () => searchVariants("Tee")]) {
      mocks.list.mockClear();
      await ask();
      expect(mocks.list).toHaveBeenCalledOnce();
      expect(mocks.list.mock.lastCall?.[1]).toMatchObject({
        token: "jwt",
        company: "comp_1",
      });
    }
  });

  it("searches without a company Spree refuses", async () => {
    mocks.list.mockImplementation(async (_, { company }) => {
      if (company) {
        throw Object.assign(new Error("Refused"), {
          code: "company_not_permitted",
        });
      }
      return page(["A"]);
    });
    expect(await lookUpSkus(["A"])).toMatchObject([{ found: true }]);
  });
});
