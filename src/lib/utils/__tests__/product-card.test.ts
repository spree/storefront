import type { Media, OptionValue, Product, Variant } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  getCardHoverMedia,
  getInitialCardVariantId,
  getProductColorVariants,
  isColorOption,
  selectRelatedProducts,
} from "@/lib/utils/product-card";

function optionValue(
  typeName: string,
  name: string,
  overrides: Partial<OptionValue> = {},
): OptionValue {
  return {
    id: `optval_${typeName}_${name}`,
    option_type_id: `opt_${typeName}`,
    name,
    label: name[0].toUpperCase() + name.slice(1),
    position: 1,
    color_code: null,
    option_type_name: typeName,
    option_type_label: typeName[0].toUpperCase() + typeName.slice(1),
    image_url: null,
    ...overrides,
  };
}

function variant(
  id: string,
  optionValues: OptionValue[],
  overrides: Partial<Variant> = {},
): Variant {
  return {
    id,
    purchasable: true,
    thumbnail_url: null,
    price: { amount: "10.00", currency: "USD" },
    original_price: null,
    option_values: optionValues,
    ...overrides,
  } as Variant;
}

describe("selectRelatedProducts", () => {
  const products = ["a", "b", "c", "d", "e"].map((id) => ({ id }));

  it("drops the current product and keeps the first ones up to the limit", () => {
    expect(
      selectRelatedProducts({ currentProductId: "b", limit: 4, products }),
    ).toEqual([{ id: "a" }, { id: "c" }, { id: "d" }, { id: "e" }]);
  });

  it("trims the extra product when the current one is not among them", () => {
    expect(
      selectRelatedProducts({ currentProductId: "z", limit: 4, products }),
    ).toEqual([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]);
  });

  it("returns nothing when the category holds only the current product", () => {
    expect(
      selectRelatedProducts({
        currentProductId: "a",
        limit: 4,
        products: [{ id: "a" }],
      }),
    ).toEqual([]);
  });
});

describe("isColorOption", () => {
  it.each([
    ["Color color", true],
    ["Colour colour", true],
    ["Finish finish", true],
    ["Size size", false],
    ["Material material", false],
  ])("%s → %s", (label, expected) => {
    expect(isColorOption(label)).toBe(expected);
  });
});

describe("getProductColorVariants", () => {
  const black = optionValue("color", "black", { color_code: "#000000" });
  const red = optionValue("color", "red");
  const small = optionValue("size", "s");
  const medium = optionValue("size", "m");

  it("gives one swatch per colour, in the order the colours appear", () => {
    const variants = [
      variant("v1", [black, small]),
      variant("v2", [black, medium]),
      variant("v3", [red, small]),
    ];

    const swatches = getProductColorVariants(variants, "v1");

    expect(swatches.map((s) => [s.optionValue.id, s.variant.id])).toEqual([
      [black.id, "v1"],
      [red.id, "v3"],
    ]);
  });

  it("prefers a purchasable variant, then the default's other options", () => {
    const variants = [
      variant("v1", [red, small], { purchasable: false }),
      variant("v2", [red, medium]),
      variant("v3", [black, medium]),
      variant("v4", [black, small]),
    ];

    const swatches = getProductColorVariants(variants, "v4");

    // Red first (it appears first), shown by its purchasable M variant.
    expect(swatches.map((s) => s.variant.id)).toEqual(["v2", "v4"]);
  });

  it("matches the default variant's size when both are purchasable", () => {
    const variants = [
      variant("v1", [red, medium]),
      variant("v2", [red, small]),
      variant("v3", [black, small]),
    ];

    const swatches = getProductColorVariants(variants, "v3");

    expect(swatches.find((s) => s.optionValue.id === red.id)?.variant.id).toBe(
      "v2",
    );
  });

  it("gives no swatches when no option is a colour", () => {
    expect(
      getProductColorVariants(
        [variant("v1", [small]), variant("v2", [medium])],
        "v1",
      ),
    ).toEqual([]);
  });

  it("gives no swatches without variants", () => {
    expect(getProductColorVariants([], null)).toEqual([]);
  });
});

describe("getInitialCardVariantId", () => {
  it("picks the default variant when it is among the variants", () => {
    expect(
      getInitialCardVariantId({
        default_variant_id: "v2",
        variants: [variant("v1", []), variant("v2", [])],
      } as Pick<Product, "default_variant_id" | "variants">),
    ).toBe("v2");
  });

  it("falls back to the first variant", () => {
    expect(
      getInitialCardVariantId({
        default_variant_id: "master",
        variants: [variant("v1", [])],
      } as Pick<Product, "default_variant_id" | "variants">),
    ).toBe("v1");
  });

  it("is null when the variants were not expanded", () => {
    expect(
      getInitialCardVariantId({
        default_variant_id: "master",
      } as Pick<Product, "default_variant_id" | "variants">),
    ).toBeNull();
  });
});

describe("getCardHoverMedia", () => {
  const image = (id: string, variantIds: string[] = []): Media =>
    ({
      id,
      media_type: "image",
      variant_ids: variantIds,
      large_url: `https://cdn.test/${id}.webp`,
      original_url: `https://cdn.test/${id}-original.webp`,
    }) as Media;

  it("is the second image of a product without variants", () => {
    expect(getCardHoverMedia([image("a"), image("b")], null)?.id).toBe("b");
  });

  it("is the shown variant's next image", () => {
    const media = [
      image("shared"),
      image("red-1", ["red"]),
      image("red-2", ["red"]),
    ];
    expect(getCardHoverMedia(media, "red")?.id).toBe("red-2");
  });

  it("falls back to a shared image, never another colour's", () => {
    const media = [
      image("blue", ["blue"]),
      image("red", ["red"]),
      image("shared"),
    ];
    expect(getCardHoverMedia(media, "red")?.id).toBe("shared");
  });

  it("is the second shared image when the variant has none of its own", () => {
    const media = [
      image("shared-1"),
      image("blue", ["blue"]),
      image("shared-2"),
    ];
    expect(getCardHoverMedia(media, "red")?.id).toBe("shared-2");
  });

  it("is null when nothing else fits", () => {
    expect(
      getCardHoverMedia(
        [image("red", ["red"]), image("blue", ["blue"])],
        "red",
      ),
    ).toBeNull();
    expect(getCardHoverMedia([image("a")], null)).toBeNull();
    expect(getCardHoverMedia(undefined, null)).toBeNull();
  });

  it("skips videos and images without a URL", () => {
    const video = { ...image("video"), media_type: "video" } as Media;
    const blank = {
      ...image("blank"),
      large_url: null,
      original_url: null,
    } as unknown as Media;
    expect(
      getCardHoverMedia([image("a"), video, blank, image("b")], null)?.id,
    ).toBe("b");
  });
});
