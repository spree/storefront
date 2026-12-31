import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  wishlists: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    items: {
      create: vi.fn(),
      delete: vi.fn(),
    },
  },
};

const mocks = vi.hoisted(() => ({
  getBuyingCompanyId: vi.fn(),
  getAccessToken: vi.fn(),
  getRefreshToken: vi.fn(),
  updateTag: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getAccessToken: mocks.getAccessToken,
  getBuyingCompanyId: mocks.getBuyingCompanyId,
  getRefreshToken: mocks.getRefreshToken,
  getLocaleOptions: async () => ({ locale: "en", country: "US" }),
  withAuthRefresh: async (fn: (options: { token: string }) => unknown) =>
    fn({ token: "jwt-token" }),
  isAuthError: (error: unknown) =>
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    (error as { status?: number }).status === 401,
}));

vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));

import {
  addToWishlist,
  getDefaultWishlist,
  getWishlistEntries,
  removeFromWishlist,
} from "../wishlists";

const auth = { token: "jwt-token" };
const item = {
  id: "wi_1",
  product_id: "prod_1",
  variant_id: "variant_1",
  wishlist_id: "wl_default",
  quantity: 1,
};

describe("wishlists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAccessToken.mockResolvedValue("jwt-token");
    mocks.getRefreshToken.mockResolvedValue(undefined);
    mockClient.wishlists.list.mockResolvedValue({
      data: [
        { id: "wl_other", is_default: false },
        { id: "wl_default", is_default: true },
      ],
    });
  });

  it("reads the default wishlist with its products, priced for the market", async () => {
    mockClient.wishlists.get.mockResolvedValue({
      id: "wl_default",
      items: [item],
    });

    await expect(getDefaultWishlist()).resolves.toEqual({
      id: "wl_default",
      items: [item],
    });
    expect(mockClient.wishlists.get).toHaveBeenCalledWith(
      "wl_default",
      { expand: ["items.product"] },
      { ...auth, locale: "en", country: "US" },
    );
    expect(mockClient.wishlists.create).not.toHaveBeenCalled();
  });

  it("creates nothing when a customer with no wishlist only reads it", async () => {
    mockClient.wishlists.list.mockResolvedValue({ data: [] });

    await expect(getDefaultWishlist()).resolves.toBeNull();
    await expect(getWishlistEntries()).resolves.toEqual([]);

    expect(mockClient.wishlists.create).not.toHaveBeenCalled();
    expect(mockClient.wishlists.get).not.toHaveBeenCalled();
  });

  it("creates a default wishlist on the first save", async () => {
    mockClient.wishlists.list.mockResolvedValue({ data: [] });
    mockClient.wishlists.create.mockResolvedValue({ id: "wl_new" });
    mockClient.wishlists.items.create.mockResolvedValue(item);

    await addToWishlist("variant_1");

    expect(mockClient.wishlists.create).toHaveBeenCalledWith(
      { name: "Wishlist", is_default: true, is_private: true },
      auth,
    );
    expect(mockClient.wishlists.items.create).toHaveBeenCalledWith(
      "wl_new",
      { variant_id: "variant_1", quantity: 1 },
      auth,
    );
  });

  it("tells a failed read apart from an empty wishlist", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockClient.wishlists.list.mockRejectedValue(new Error("Bad gateway"));

    await expect(getWishlistEntries()).resolves.toBeNull();
  });

  it("asks nothing of the Store API for a guest", async () => {
    mocks.getAccessToken.mockResolvedValue(undefined);

    await expect(getDefaultWishlist()).resolves.toBeNull();
    await expect(getWishlistEntries()).resolves.toEqual([]);
    expect(mockClient.wishlists.list).not.toHaveBeenCalled();
  });

  it("treats an expired session as a guest", async () => {
    mockClient.wishlists.list.mockRejectedValue(
      Object.assign(new Error("unauthorized"), { status: 401 }),
    );

    await expect(getDefaultWishlist()).resolves.toBeNull();
  });

  it("lists the saved product and variant ids", async () => {
    mockClient.wishlists.get.mockResolvedValue({
      id: "wl_default",
      items: [item],
    });

    await expect(getWishlistEntries()).resolves.toEqual([
      { id: "wi_1", productId: "prod_1", variantId: "variant_1" },
    ]);
  });

  it("saves a variant to the default wishlist", async () => {
    mockClient.wishlists.items.create.mockResolvedValue(item);

    await expect(addToWishlist("variant_1")).resolves.toEqual({
      success: true,
      item: { id: "wi_1", productId: "prod_1", variantId: "variant_1" },
    });
    expect(mockClient.wishlists.items.create).toHaveBeenCalledWith(
      "wl_default",
      { variant_id: "variant_1", quantity: 1 },
      auth,
    );
    expect(mocks.updateTag).toHaveBeenCalledWith("wishlist");
  });

  it("removes an item from the default wishlist", async () => {
    mockClient.wishlists.items.delete.mockResolvedValue(undefined);

    await expect(removeFromWishlist("wi_1")).resolves.toEqual({
      success: true,
    });
    expect(mockClient.wishlists.items.delete).toHaveBeenCalledWith(
      "wl_default",
      "wi_1",
      auth,
    );
    expect(mocks.updateTag).toHaveBeenCalledWith("wishlist");
  });

  it("reports a refused save", async () => {
    mockClient.wishlists.items.create.mockRejectedValue(
      new Error("Variant is not available"),
    );

    await expect(addToWishlist("variant_1")).resolves.toEqual({
      success: false,
      error: "Variant is not available",
    });
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });

  it("prices and saves for the company the customer chose", async () => {
    mocks.getBuyingCompanyId.mockResolvedValue("comp_1");
    mockClient.wishlists.items.create.mockResolvedValue(item);
    await getDefaultWishlist();
    expect(await addToWishlist("variant_1")).toEqual({
      success: true,
      item: { id: "wi_1", productId: "prod_1", variantId: "variant_1" },
    });

    expect(mockClient.wishlists.get.mock.lastCall?.at(-1)).toMatchObject({
      token: "jwt-token",
      company: "comp_1",
    });
    expect(
      mockClient.wishlists.items.create.mock.lastCall?.at(-1),
    ).toMatchObject({ company: "comp_1" });
    mocks.getBuyingCompanyId.mockReset();
  });
});
