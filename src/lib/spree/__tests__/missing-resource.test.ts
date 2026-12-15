import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getProduct,
  getCategory,
  getCollection,
  getPolicy,
  getSeller,
  createClient,
  flags,
} = vi.hoisted(() => ({
  getProduct: vi.fn(),
  getCategory: vi.fn(),
  getCollection: vi.fn(),
  getPolicy: vi.fn(),
  getSeller: vi.fn(),
  createClient: vi.fn(),
  flags: { marketplace: true },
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
  isMarketplaceEnabled: () => flags.marketplace,
}));

createClient.mockReturnValue({
  products: { get: getProduct },
  categories: { get: getCategory },
  collections: { get: getCollection },
  policies: { get: getPolicy },
  sellers: { get: getSeller },
});

import { checkStorefrontResource } from "@/lib/spree/missing-resource";

const options = { country: "de", locale: "de" };

function apiError(status: number): SpreeError {
  return new SpreeError(
    { error: { code: "error", message: "Store API error" } },
    status,
  );
}

describe("checkStorefrontResource", () => {
  beforeEach(() => {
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
    flags.marketplace = true;
  });

  it("checks collection pages by permalink", async () => {
    await expect(
      checkStorefrontResource("/collections/summer-sale", options),
    ).resolves.toBe("found");
    expect(getCollection).toHaveBeenCalledWith(
      "summer-sale",
      { fields: ["id", "permalink"] },
      options,
    );

    getCollection.mockRejectedValue(apiError(404));
    await expect(
      checkStorefrontResource("/collections/gone", options),
    ).resolves.toBe("missing");
  });

  it("leaves the collections index and nested paths to the page", async () => {
    for (const path of ["/collections", "/collections/a/b"]) {
      await expect(checkStorefrontResource(path, options)).resolves.toBe(
        "found",
      );
    }
    expect(getCollection).not.toHaveBeenCalled();
  });

  it("checks seller profiles by slug on marketplace builds", async () => {
    await expect(
      checkStorefrontResource("/sellers/sparks-audio", options),
    ).resolves.toBe("found");
    expect(getSeller).toHaveBeenCalledWith(
      "sparks-audio",
      { fields: ["id"] },
      options,
    );

    getSeller.mockRejectedValue(apiError(404));
    await expect(
      checkStorefrontResource("/sellers/gone", options),
    ).resolves.toBe("missing");
  });

  it("leaves the seller directory to the page on marketplace builds", async () => {
    await expect(checkStorefrontResource("/sellers", options)).resolves.toBe(
      "found",
    );
    expect(getSeller).not.toHaveBeenCalled();
  });

  it("treats every seller URL as missing when the marketplace is off", async () => {
    flags.marketplace = false;

    await expect(checkStorefrontResource("/sellers", options)).resolves.toBe(
      "missing",
    );
    await expect(
      checkStorefrontResource("/sellers/sparks-audio", options),
    ).resolves.toBe("missing");
    await expect(checkStorefrontResource("/sellersfoo", options)).resolves.toBe(
      "found",
    );
    expect(getSeller).not.toHaveBeenCalled();
  });

  it("asks for the record in the URL's country and language", async () => {
    await expect(
      checkStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe("found");
    expect(getProduct).toHaveBeenCalledWith(
      "t-shirt",
      { fields: ["id", "slug"] },
      options,
    );
  });

  it("reports a product, category or policy the Store API answers 404 for", async () => {
    getProduct.mockRejectedValue(apiError(404));
    getCategory.mockRejectedValue(apiError(404));
    getPolicy.mockRejectedValue(apiError(404));

    await expect(
      checkStorefrontResource("/products/gone", options),
    ).resolves.toBe("missing");
    await expect(
      checkStorefrontResource("/c/men/shirts", options),
    ).resolves.toBe("missing");
    await expect(
      checkStorefrontResource("/policies/gone", options),
    ).resolves.toBe("missing");
    expect(getCategory).toHaveBeenCalledWith(
      "men/shirts",
      { fields: ["id", "permalink"] },
      options,
    );
  });

  it("decodes path segments the way the page receives them", async () => {
    await checkStorefrontResource("/products/caf%C3%A9", options);

    expect(getProduct).toHaveBeenCalledWith(
      "café",
      { fields: ["id", "slug"] },
      options,
    );
  });

  it("returns the current path of a record reached by an old slug or permalink", async () => {
    getProduct.mockResolvedValue({ id: "prod_1", slug: "linen-overshirt" });
    getCategory.mockResolvedValue({ id: "ctg_1", permalink: "men/tops" });
    getCollection.mockResolvedValue({
      id: "coll_1",
      permalink: "summer-deals",
    });
    getPolicy.mockResolvedValue({ id: "pol_1", slug: "returns" });

    await expect(
      checkStorefrontResource("/products/linen-shirt", options),
    ).resolves.toEqual({ movedTo: "/products/linen-overshirt" });
    await expect(
      checkStorefrontResource("/c/men/shirts", options),
    ).resolves.toEqual({ movedTo: "/c/men/tops" });
    await expect(
      checkStorefrontResource("/collections/summer-sale", options),
    ).resolves.toEqual({ movedTo: "/collections/summer-deals" });
    await expect(
      checkStorefrontResource("/policies/return-policy", options),
    ).resolves.toEqual({ movedTo: "/policies/returns" });
  });

  it("finds a record under its current slug or permalink", async () => {
    getProduct.mockResolvedValue({ id: "prod_1", slug: "café" });
    getCategory.mockResolvedValue({ id: "ctg_1", permalink: "men/shirts" });

    await expect(
      checkStorefrontResource("/products/caf%C3%A9", options),
    ).resolves.toBe("found");
    await expect(
      checkStorefrontResource("/c/men/shirts", options),
    ).resolves.toBe("found");
  });

  it("encodes the current slug into the path it redirects to", async () => {
    getProduct.mockResolvedValue({ id: "prod_1", slug: "café crème" });

    await expect(
      checkStorefrontResource("/products/prod_1", options),
    ).resolves.toEqual({ movedTo: "/products/caf%C3%A9%20cr%C3%A8me" });
  });

  it("leaves the decision to the page when the Store API fails", async () => {
    getProduct.mockRejectedValue(apiError(500));
    await expect(
      checkStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe("found");

    getProduct.mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      checkStorefrontResource("/products/t-shirt", options),
    ).resolves.toBe("found");
  });

  it("cancels a slow lookup with a single, unretried request", async () => {
    await checkStorefrontResource("/products/t-shirt", options);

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
      "/wholesale/products/t-shirt",
      "/products/%E0%A4%A",
      "/products/..%2F..%2Fcustomers%2Fme",
      "/products/..",
      "/c/men/%2E%2E",
      "/policies/terms%3Fexpand%3Dall",
      "/policies/terms%23x",
      "/products/a%5C..%5Cb",
    ]) {
      await expect(checkStorefrontResource(path, options)).resolves.toBe(
        "found",
      );
    }
    expect(getProduct).not.toHaveBeenCalled();
    expect(getCategory).not.toHaveBeenCalled();
    expect(getPolicy).not.toHaveBeenCalled();
  });
});
