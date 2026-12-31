import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getProduct,
  getCategory,
  getCollection,
  getPolicy,
  getSeller,
  getStore,
  createClient,
} = vi.hoisted(() => ({
  getProduct: vi.fn(),
  getCategory: vi.fn(),
  getCollection: vi.fn(),
  getPolicy: vi.fn(),
  getSeller: vi.fn(),
  getStore: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@spree/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@spree/sdk")>()),
  createClient,
}));

vi.mock("@/lib/spree/config", () => ({
  getConfig: () => ({
    baseUrl: "https://api.example",
    publishableKey: "pk_test",
  }),
}));

createClient.mockReturnValue({
  products: { get: getProduct },
  categories: { get: getCategory },
  collections: { get: getCollection },
  policies: { get: getPolicy },
  sellers: { get: getSeller },
  store: { get: getStore },
});

import {
  clearMissingResourceCache,
  isMissingStorefrontResource,
} from "@/lib/spree/missing-resource";
import { clearSellerPagesCache } from "@/lib/spree/seller-pages";

const options = { country: "DE", locale: "de" } as const;

function apiError(status: number): SpreeError {
  return new SpreeError(
    { error: { code: "error", message: "Store API error" } },
    status,
  );
}

describe("isMissingStorefrontResource", () => {
  beforeEach(() => {
    clearMissingResourceCache();
    vi.useRealTimers();
    getProduct.mockReset();
    getCategory.mockReset();
    getPolicy.mockReset();
    getProduct.mockResolvedValue({ id: "prod_1" });
    getCategory.mockResolvedValue({ id: "ctg_1" });
    getPolicy.mockResolvedValue({ id: "pol_1" });
    getSeller.mockReset();
    getSeller.mockResolvedValue({ id: "sel_1" });
    getCollection.mockReset();
    getCollection.mockResolvedValue({ id: "coll_1" });
    clearSellerPagesCache();
    getStore.mockReset();
    getStore.mockResolvedValue({ seller_pages: true });
  });

  it("checks collection pages by permalink", async () => {
    await expect(
      isMissingStorefrontResource("/collections/summer-sale", options),
    ).resolves.toBe(false);
    expect(getCollection).toHaveBeenCalledWith(
      "summer-sale",
      { fields: ["id"] },
      options,
    );

    getCollection.mockRejectedValue(apiError(404));
    await expect(
      isMissingStorefrontResource("/collections/gone", options),
    ).resolves.toBe(true);
  });

  it("leaves the collections index and nested paths to the page", async () => {
    for (const path of ["/collections", "/collections/a/b"]) {
      await expect(isMissingStorefrontResource(path, options)).resolves.toBe(
        false,
      );
    }
    expect(getCollection).not.toHaveBeenCalled();
  });

  it("checks seller profiles by slug in a store that shows sellers", async () => {
    await expect(
      isMissingStorefrontResource("/sellers/sparks-audio", options),
    ).resolves.toBe(false);
    expect(getSeller).toHaveBeenCalledWith(
      "sparks-audio",
      { fields: ["id"] },
      options,
    );

    getSeller.mockRejectedValue(apiError(404));
    await expect(
      isMissingStorefrontResource("/sellers/gone", options),
    ).resolves.toBe(true);
  });

  it("leaves the seller directory to the page in a store that shows sellers", async () => {
    await expect(
      isMissingStorefrontResource("/sellers", options),
    ).resolves.toBe(false);
    expect(getSeller).not.toHaveBeenCalled();
  });

  it("treats every seller URL as missing when the store doesn't show sellers", async () => {
    getStore.mockResolvedValue({ seller_pages: false });

    await expect(
      isMissingStorefrontResource("/sellers", options),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/sellers/sparks-audio", options),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/sellersfoo", options),
    ).resolves.toBe(false);
    expect(getSeller).not.toHaveBeenCalled();
  });

  it("asks for the setting only on seller URLs", async () => {
    await isMissingStorefrontResource("/products/tee", options);
    await isMissingStorefrontResource("/sellersfoo", options);
    expect(getStore).not.toHaveBeenCalled();
  });

  it("follows the setting within a minute", async () => {
    vi.useFakeTimers();
    getStore.mockResolvedValue({ seller_pages: false });
    await expect(
      isMissingStorefrontResource("/sellers", options),
    ).resolves.toBe(true);

    getStore.mockResolvedValue({ seller_pages: true });
    vi.advanceTimersByTime(61 * 1000);
    await expect(
      isMissingStorefrontResource("/sellers", options),
    ).resolves.toBe(false);
    expect(getStore).toHaveBeenCalledTimes(2);
  });

  it("leaves seller pages to the page when the setting can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getStore.mockRejectedValue(new Error("down"));

    await expect(
      isMissingStorefrontResource("/sellers", options),
    ).resolves.toBe(false);
  });

  it("keeps the answers for two companies of a customer apart", async () => {
    const jwt = `h.${btoa(JSON.stringify({ user_id: "42" }))}.s`;
    getProduct.mockImplementation(async (_slug, _params, { company }) => {
      if (company !== "comp_1") throw apiError(404);
      return { id: "prod_1" };
    });
    for (const [company, missing] of [
      ["comp_1", false],
      ["comp_2", true],
      ["comp_1", false],
    ] as const) {
      await expect(
        isMissingStorefrontResource("/products/catalog-only", {
          ...options,
          token: jwt,
          company,
        }),
      ).resolves.toBe(missing);
    }
  });

  it("asks for the record in the URL's country and language", async () => {
    await expect(
      isMissingStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe(false);
    expect(getProduct).toHaveBeenCalledWith(
      "t-shirt",
      { fields: ["id"] },
      options,
    );
  });

  it("reports a product, category or policy the Store API answers 404 for", async () => {
    getProduct.mockRejectedValue(apiError(404));
    getCategory.mockRejectedValue(apiError(404));
    getPolicy.mockRejectedValue(apiError(404));

    await expect(
      isMissingStorefrontResource("/products/gone", options),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/c/men/shirts", options),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/policies/gone", options),
    ).resolves.toBe(true);
    expect(getCategory).toHaveBeenCalledWith(
      "men/shirts",
      { fields: ["id"] },
      options,
    );
  });

  it("decodes path segments the way the page receives them", async () => {
    await isMissingStorefrontResource("/products/caf%C3%A9", options);

    expect(getProduct).toHaveBeenCalledWith(
      "café",
      { fields: ["id"] },
      options,
    );
  });

  it("leaves the decision to the page when the Store API fails", async () => {
    getProduct.mockRejectedValue(apiError(500));
    await expect(
      isMissingStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe(false);

    getProduct.mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      isMissingStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe(false);
  });

  it("cancels a slow lookup with a single, unretried request", async () => {
    await isMissingStorefrontResource("/products/t-shirt", options);

    const config = createClient.mock.calls[0]?.[0];
    expect(config).toMatchObject({
      baseUrl: "https://api.example",
      publishableKey: "pk_test",
      retry: false,
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}"));
    await config.fetch("https://api.example/products/t-shirt", {});
    expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    fetchSpy.mockRestore();
  });

  it("skips paths that are not product, category or policy pages", async () => {
    for (const path of [
      "/products",
      "/products/t-shirt/extra",
      "/c",
      "/cart",
      "/products/%E0%A4%A",
      "/products/..%2F..%2Fcustomers%2Fme",
      "/products/..",
      "/c/men/%2E%2E",
      "/policies/terms%3Fexpand%3Dall",
      "/policies/terms%23x",
      "/products/a%5C..%5Cb",
      "/c/..%09/..%09/..%09/..%09/customers",
      "/c/men/..%0A",
      "/products/..%0D",
      "/products/a%00b",
      "/products/..%2509",
    ]) {
      await expect(isMissingStorefrontResource(path, options)).resolves.toBe(
        false,
      );
    }
    expect(getProduct).not.toHaveBeenCalled();
    expect(getCategory).not.toHaveBeenCalled();
    expect(getPolicy).not.toHaveBeenCalled();
  });
  it("looks a product up as the signed-in customer, the way its page does", async () => {
    const asCustomer = { ...options, token: "customer-jwt" };

    getProduct.mockResolvedValue({ id: "prod_catalog_only" });
    await expect(
      isMissingStorefrontResource("/products/catalog-only", asCustomer),
    ).resolves.toBe(false);
    expect(getProduct).toHaveBeenCalledWith(
      "catalog-only",
      { fields: ["id"] },
      asCustomer,
    );

    // Outside the customer's catalogs the Store API still answers 404.
    getProduct.mockRejectedValue(apiError(404));
    await expect(
      isMissingStorefrontResource("/products/elsewhere", asCustomer),
    ).resolves.toBe(true);
  });

  it("reads categories, collections, policies and sellers as a guest, like their pages", async () => {
    const asCustomer = { ...options, token: "customer-jwt" };

    await isMissingStorefrontResource("/c/men/shirts", asCustomer);
    await isMissingStorefrontResource("/collections/summer", asCustomer);
    await isMissingStorefrontResource("/policies/returns", asCustomer);
    await isMissingStorefrontResource("/sellers/sparks", asCustomer);

    expect(getCategory).toHaveBeenCalledWith(
      "men/shirts",
      { fields: ["id"] },
      options,
    );
    expect(getCollection).toHaveBeenCalledWith(
      "summer",
      { fields: ["id"] },
      options,
    );
    expect(getPolicy).toHaveBeenCalledWith("returns", options);
    expect(getSeller).toHaveBeenCalledWith(
      "sparks",
      { fields: ["id"] },
      options,
    );
  });

  it("reads a policy as a guest also in a store that requires sign-in", async () => {
    const closed = { ...options, token: "customer-jwt", signInRequired: true };

    await isMissingStorefrontResource("/policies/returns", closed);
    await isMissingStorefrontResource("/collections/summer", closed);

    expect(getPolicy).toHaveBeenCalledWith("returns", options);
    expect(getCollection).toHaveBeenCalledWith(
      "summer",
      { fields: ["id"] },
      { ...options, token: "customer-jwt" },
    );
  });

  it("reuses an answer instead of asking the Store API on every visit", async () => {
    await isMissingStorefrontResource("/products/tee", options);
    await isMissingStorefrontResource("/products/tee", options);
    expect(getProduct).toHaveBeenCalledTimes(1);

    getCategory.mockRejectedValue(apiError(404));
    await isMissingStorefrontResource("/c/gone", options);
    await expect(isMissingStorefrontResource("/c/gone", options)).resolves.toBe(
      true,
    );
    expect(getCategory).toHaveBeenCalledTimes(1);
  });

  it("keeps answers apart by country and language", async () => {
    await isMissingStorefrontResource("/products/tee", options);
    await isMissingStorefrontResource("/products/tee", {
      country: "US",
      locale: "en",
    });
    expect(getProduct).toHaveBeenCalledTimes(2);
  });

  it("asks again once an answer is old, and sooner for a missing record", async () => {
    vi.useFakeTimers();
    await isMissingStorefrontResource("/products/tee", options);
    getCategory.mockRejectedValue(apiError(404));
    await isMissingStorefrontResource("/c/new", options);

    vi.advanceTimersByTime(61 * 1000);
    await isMissingStorefrontResource("/products/tee", options);
    await isMissingStorefrontResource("/c/new", options);
    expect(getProduct).toHaveBeenCalledTimes(1);
    expect(getCategory).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5 * 60 * 1000);
    await isMissingStorefrontResource("/products/tee", options);
    expect(getProduct).toHaveBeenCalledTimes(2);
  });

  it("does not keep an answer the Store API failed to give", async () => {
    getPolicy.mockRejectedValueOnce(apiError(503));
    await isMissingStorefrontResource("/policies/returns", options);
    await isMissingStorefrontResource("/policies/returns", options);
    expect(getPolicy).toHaveBeenCalledTimes(2);
  });

  it("keeps a customer's product answer to that customer", async () => {
    const jwtFor = (userId: string) =>
      `h.${btoa(JSON.stringify({ user_id: userId }))}.sig-${userId}`;
    const alice = { ...options, token: jwtFor("1") };
    const bob = { ...options, token: jwtFor("2") };

    await isMissingStorefrontResource("/products/catalog-only", alice);
    getProduct.mockRejectedValue(apiError(404));
    await expect(
      isMissingStorefrontResource("/products/catalog-only", bob),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/products/catalog-only", options),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/products/catalog-only", alice),
    ).resolves.toBe(false);
    expect(getProduct).toHaveBeenCalledTimes(3);
  });

  it("does not hand a customer's answer to a token forged with their id", async () => {
    const claims = btoa(JSON.stringify({ user_id: "1" }));
    const alice = { ...options, token: `h.${claims}.alice-signature` };
    const forged = { ...options, token: `h.${claims}.forged` };

    getProduct.mockRejectedValueOnce(apiError(404));
    await isMissingStorefrontResource("/products/catalog-only", alice);
    getProduct.mockRejectedValueOnce(apiError(401));
    await expect(
      isMissingStorefrontResource("/products/catalog-only", forged),
    ).resolves.toBe(false);
    expect(getProduct).toHaveBeenCalledTimes(2);
  });

  it("asks again when the caller wants a fresh answer, and keeps it", async () => {
    await isMissingStorefrontResource("/products/tee", options);
    getProduct.mockRejectedValue(apiError(404));
    await expect(
      isMissingStorefrontResource("/products/tee", options, { fresh: true }),
    ).resolves.toBe(true);
    await expect(
      isMissingStorefrontResource("/products/tee", options),
    ).resolves.toBe(true);
    expect(getProduct).toHaveBeenCalledTimes(2);
  });

  it("does not reuse a product answer for a token without a customer id", async () => {
    const asCustomer = { ...options, token: "customer-jwt" };
    await isMissingStorefrontResource("/products/tee", asCustomer);
    await isMissingStorefrontResource("/products/tee", asCustomer);
    expect(getProduct).toHaveBeenCalledTimes(2);
  });
});
