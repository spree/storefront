import { beforeEach, describe, expect, it, vi } from "vitest";

const { api, getLiveAccessToken, latest, updateTag } = vi.hoisted(() => ({
  latest: vi.fn(),
  updateTag: vi.fn(),
  api: { channel: vi.fn(), categories: vi.fn() },
  getLiveAccessToken: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({
    channel: { get: api.channel },
    categories: { list: api.categories },
  }),
  getLiveAccessToken,
  getLocaleOptions: vi.fn(),
}));
vi.mock("@/lib/spree/storefront-access", () => ({
  latestStorefrontAccess: latest,
}));
vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  updateTag,
}));

import { getCategories } from "@/lib/data/categories";
import {
  applyStorefrontAccessChange,
  getSharedReadToken,
  isCatalogClosedToVisitor,
} from "@/lib/data/storefront-access";

const market = { country: "US", locale: "en" } as const;

describe("storefront access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getLiveAccessToken.mockResolvedValue(undefined);
    api.categories.mockResolvedValue({ data: [] });
  });

  it.each(["public", "prices_hidden", "company_required"])(
    "shares reads between everyone under %s, without touching the session",
    async (storefront_access) => {
      api.channel.mockResolvedValue({ storefront_access });

      await expect(getSharedReadToken()).resolves.toBeUndefined();
      await expect(isCatalogClosedToVisitor()).resolves.toBe(false);
      expect(getLiveAccessToken).not.toHaveBeenCalled();
    },
  );

  it("reads the catalog as the customer when sign-in is required", async () => {
    api.channel.mockResolvedValue({ storefront_access: "login_required" });
    getLiveAccessToken.mockResolvedValue("jwt");

    await expect(isCatalogClosedToVisitor()).resolves.toBe(false);
    await getCategories({}, market);

    expect(api.categories).toHaveBeenCalledWith(
      {},
      { ...market, token: "jwt" },
    );
  });

  it("is closed to a guest when sign-in is required", async () => {
    api.channel.mockResolvedValue({ storefront_access: "login_required" });

    await expect(isCatalogClosedToVisitor()).resolves.toBe(true);
  });

  it("counts as open when Spree can't be asked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.channel.mockRejectedValue(new Error("down"));

    await expect(isCatalogClosedToVisitor()).resolves.toBe(false);
  });

  it.each([
    ["closed", "public", ["login_required", "login_required"], true],
    ["opened", "login_required", ["public", "public"], true],
    ["hid its prices", "public", ["prices_hidden", "prices_hidden"], true],
    ["did not change", "public", ["public"], false],
    [
      "has only an outdated answer",
      "login_required",
      ["public", "login_required"],
      false,
    ],
    ["can't be asked", "login_required", [null], false],
    [
      "can't confirm an outdated answer",
      "login_required",
      ["public", null],
      false,
    ],
  ])("when the store %s", async (_, cached, answers, cleared) => {
    api.channel.mockResolvedValue({ storefront_access: cached });
    latest.mockReset();
    for (const answer of answers) latest.mockResolvedValueOnce(answer);

    await expect(applyStorefrontAccessChange()).resolves.toBe(cleared);
    const tags = updateTag.mock.calls.flat();
    if (cleared) {
      expect(tags).toEqual(
        expect.arrayContaining(["channel", "products", "categories"]),
      );
    } else {
      expect(tags).toEqual([]);
    }
  });
});
