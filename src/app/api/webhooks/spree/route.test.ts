// @vitest-environment node
import { createHmac } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleEmailConfirmation,
  handleOrderGroupCompleted,
  handleOrderPlaced,
} from "@/lib/webhooks/handlers";
import { PRODUCT_CATALOG_EVENTS } from "@/lib/webhooks/products";
import { POST } from "./route";

vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
}));

vi.mock("@/lib/webhooks/handlers", () => ({
  handleDataRequestConfirmation: vi.fn(),
  handleEmailConfirmation: vi.fn(),
  handleOrderCanceled: vi.fn(),
  handleOrderFulfilled: vi.fn(),
  handleOrderGroupCompleted: vi.fn(),
  handleOrderPlaced: vi.fn(),
  handlePasswordReset: vi.fn(),
}));

const SECRET = "whsec_test";
const mockRevalidateTag = vi.mocked(revalidateTag);

function signedRequest(
  name: string,
  data: unknown,
  secret = SECRET,
): NextRequest {
  const body = JSON.stringify({ id: "evt_1", name, data });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return new NextRequest("https://shop.example/api/webhooks/spree", {
    method: "POST",
    body,
    headers: {
      "x-spree-webhook-signature": signature,
      "x-spree-webhook-timestamp": timestamp,
      "x-spree-webhook-event": name,
    },
  });
}

const product = { id: "prod_86Rf07xd4z", slug: "dual-basket-air-fryer" };

describe("POST /api/webhooks/spree — product events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(PRODUCT_CATALOG_EVENTS)(
    "expires product lists, search and the product on %s",
    async (name) => {
      const response = await POST(signedRequest(name, product));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true, handled: true });
      const tags = mockRevalidateTag.mock.calls.map(([tag]) => tag);
      expect(tags).toEqual(
        expect.arrayContaining([
          "products",
          "products-wholesale",
          "product-filters",
          "product-filters-wholesale",
          "product:prod_86Rf07xd4z",
          "product:dual-basket-air-fryer",
          "product:prod_86Rf07xd4z-wholesale",
          "product:dual-basket-air-fryer-wholesale",
        ]),
      );
      for (const [, profile] of mockRevalidateTag.mock.calls) {
        expect(profile).toEqual({ expire: 0 });
      }
    },
  );

  it("rejects a product event with a bad signature", async () => {
    const response = await POST(
      signedRequest("product.drafted", product, "wrong_secret"),
    );

    expect(response.status).toBe(401);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("ignores product events the storefront does not cache on", async () => {
    const response = await POST(signedRequest("product.out_of_stock", product));

    expect(await response.json()).toEqual({ received: true, handled: false });
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/spree — store events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("expires the cached store on store.updated", async () => {
    const response = await POST(
      signedRequest("store.updated", { id: "store_1", name: "Acme" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(mockRevalidateTag.mock.calls).toEqual([["store", { expire: 0 }]]);
  });

  it("rejects a store event with a bad signature", async () => {
    const response = await POST(
      signedRequest("store.updated", { id: "store_1" }, "wrong_secret"),
    );

    expect(response.status).toBe(401);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/spree — order events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("sends a split checkout's confirmation from order_group.completed", async () => {
    const response = await POST(
      signedRequest("order_group.completed", { id: "og_1", orders: [] }),
    );

    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(vi.mocked(handleOrderGroupCompleted)).toHaveBeenCalledTimes(1);
  });

  it("ignores the deprecated order.completed alias of order.placed", async () => {
    const response = await POST(
      signedRequest("order.completed", { id: "or_1" }),
    );

    expect(await response.json()).toEqual({ received: true, handled: false });
    expect(vi.mocked(handleOrderPlaced)).not.toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/spree — customer events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("sends the confirmation email of who registered a company", async () => {
    const response = await POST(
      signedRequest("customer.email_confirmation_requested", {
        email: "hana@example.com",
        confirmation_token: "token",
      }),
    );

    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(vi.mocked(handleEmailConfirmation)).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/webhooks/spree — collection events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  const collection = { id: "coll_4kRt8xLq", permalink: "new-arrivals" };

  it.each([
    "collection.created",
    "collection.updated",
    "collection.deleted",
    "collection.published",
    "collection.unpublished",
  ])("expires collection lists and the collection on %s", async (name) => {
    const response = await POST(signedRequest(name, collection));

    expect(await response.json()).toEqual({ received: true, handled: true });
    const tags = mockRevalidateTag.mock.calls.map(([tag]) => tag);
    expect(tags).toEqual([
      "collections",
      "collection:coll_4kRt8xLq",
      "collection:new-arrivals",
      "collection-products:coll_4kRt8xLq",
    ]);
    for (const [, profile] of mockRevalidateTag.mock.calls) {
      expect(profile).toEqual({ expire: 0 });
    }
  });

  it.each(["product_collection.created", "product_collection.deleted"])(
    "expires the collection's products and the lists on %s",
    async (name) => {
      const response = await POST(
        signedRequest(name, {
          id: "pc_1",
          product_id: "prod_86Rf07xd4z",
          collection_id: "coll_4kRt8xLq",
        }),
      );

      expect(await response.json()).toEqual({ received: true, handled: true });
      expect(mockRevalidateTag.mock.calls.map(([tag]) => tag)).toEqual([
        "collections",
        "collection-products:coll_4kRt8xLq",
      ]);
    },
  );
});

describe("POST /api/webhooks/spree — category events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  const category = { id: "ctg_9sLq2wXa", permalink: "women/outerwear" };

  it.each([
    "category.created",
    "category.updated",
    "category.deleted",
    "category.published",
    "category.unpublished",
  ])("expires category lists, pages and products on %s", async (name) => {
    const response = await POST(signedRequest(name, category));

    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(mockRevalidateTag.mock.calls.map(([tag]) => tag)).toEqual([
      "categories",
      "category",
      "category-banner",
      "category-products:ctg_9sLq2wXa",
      "products",
      "product-filters",
      "products-wholesale",
      "product-filters-wholesale",
    ]);
    for (const [, profile] of mockRevalidateTag.mock.calls) {
      expect(profile).toEqual({ expire: 0 });
    }
  });

  it.each(["product_category.created", "product_category.deleted"])(
    "expires the category's products and product pages on %s",
    async (name) => {
      const response = await POST(
        signedRequest(name, {
          id: "pcat_1",
          product_id: "prod_86Rf07xd4z",
          category_id: "ctg_9sLq2wXa",
        }),
      );

      expect(await response.json()).toEqual({ received: true, handled: true });
      expect(mockRevalidateTag.mock.calls.map(([tag]) => tag)).toEqual([
        "category-products:ctg_9sLq2wXa",
        "products",
        "product-filters",
        "products-wholesale",
        "product-filters-wholesale",
      ]);
    },
  );
});

describe("POST /api/webhooks/spree — seller events", () => {
  beforeEach(() => {
    vi.stubEnv("SPREE_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  const seller = { id: "sel_3hTz8kPq", slug: "north-wind-outfitters" };
  const sellerTags = [
    "sellers",
    "seller:sel_3hTz8kPq",
    "seller:north-wind-outfitters",
    "seller-products:sel_3hTz8kPq",
  ];

  it("expires the seller's profile and products on seller.created", async () => {
    const response = await POST(signedRequest("seller.created", seller));

    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(mockRevalidateTag.mock.calls.map(([tag]) => tag)).toEqual(
      sellerTags,
    );
  });

  it.each([
    "seller.updated",
    "seller.approved",
    "seller.suspended",
    "seller.rejected",
    "seller.deleted",
  ])("also expires every product listing on %s", async (name) => {
    const response = await POST(signedRequest(name, seller));

    expect(await response.json()).toEqual({ received: true, handled: true });
    expect(mockRevalidateTag.mock.calls.map(([tag]) => tag)).toEqual([
      ...sellerTags,
      "products",
      "product-filters",
      "products-wholesale",
      "product-filters-wholesale",
    ]);
    for (const [, profile] of mockRevalidateTag.mock.calls) {
      expect(profile).toEqual({ expire: 0 });
    }
  });
});
