import { beforeEach, describe, expect, it } from "vitest";
import {
  PENDING_CONTEXT_TTL_MS,
  rememberProductPageVariant,
  saveProductCardContext,
  takeProductCardContext,
} from "@/lib/utils/product-card-context";

const product = {
  productId: "prod_1",
  variantIds: ["var_red", "var_blue"],
  categoryIds: ["ctg_shoes", "ctg_sale"],
};

describe("product card context", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "");
  });

  it("hands a card click's variant and category to that product's page", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_red",
      categoryId: "ctg_sale",
    });

    expect(takeProductCardContext(product)).toEqual({
      productId: "prod_1",
      variantId: "var_red",
      categoryId: "ctg_sale",
    });
  });

  it("keeps the context in the history entry for a refresh, not for a later visit", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_red",
      categoryId: null,
    });
    takeProductCardContext(product);

    // A refresh of the same entry.
    expect(takeProductCardContext(product)?.variantId).toBe("var_red");

    // A later visit is a new history entry without that state.
    window.history.replaceState(null, "");
    expect(takeProductCardContext(product)).toBeNull();
  });

  it("is used up by the next product page, even another product's", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_red",
      categoryId: null,
    });

    expect(
      takeProductCardContext({ ...product, productId: "prod_2" }),
    ).toBeNull();
    window.history.replaceState(null, "");
    expect(takeProductCardContext(product)).toBeNull();
  });

  it("ignores a context left by a navigation that never arrived", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_red",
      categoryId: null,
    });

    expect(
      takeProductCardContext({
        ...product,
        now: Date.now() + PENDING_CONTEXT_TTL_MS + 1,
      }),
    ).toBeNull();
  });

  it("drops a variant or category the product does not have", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_other",
      categoryId: "ctg_sale",
    });
    expect(takeProductCardContext(product)).toEqual({
      productId: "prod_1",
      variantId: null,
      categoryId: "ctg_sale",
    });

    saveProductCardContext({
      productId: "prod_1",
      variantId: "var_other",
      categoryId: "ctg_other",
    });
    window.history.replaceState(null, "");
    expect(takeProductCardContext(product)).toBeNull();
  });

  it("ignores a malformed stored value", () => {
    window.sessionStorage.setItem(
      "spree:product-card-context",
      '{"productId":1}',
    );
    expect(takeProductCardContext(product)).toBeNull();
    window.sessionStorage.setItem("spree:product-card-context", "{");
    expect(takeProductCardContext(product)).toBeNull();
  });

  it("remembers the variant picked on the page, keeping the category", () => {
    saveProductCardContext({
      productId: "prod_1",
      variantId: null,
      categoryId: "ctg_sale",
    });
    takeProductCardContext(product);
    rememberProductPageVariant("prod_1", "var_blue");

    expect(takeProductCardContext(product)).toEqual({
      productId: "prod_1",
      variantId: "var_blue",
      categoryId: "ctg_sale",
    });
  });
});
