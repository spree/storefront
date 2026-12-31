import type { CustomField, Price, Product, Store, Variant } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  buildItemListJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  gtinFromBarcode,
  productBrand,
  socialProfileUrl,
  twitterHandle,
  variantUrl,
} from "@/lib/seo";

const baseStore: Store = {
  id: "store_1",
  name: "Acme",
  seo_title: null,
  meta_description: null,
  meta_keywords: null,
  facebook: null,
  twitter: null,
  instagram: null,
  customer_support_email: null,
  logo_url: null,
  storefront_url: null,
  company_registration: false,
  seller_pages: false,
};

describe("socialProfileUrl", () => {
  it.each([
    ["acme", "https://facebook.com/acme"],
    ["@acme", "https://facebook.com/acme"],
    ["  acme.store  ", "https://facebook.com/acme.store"],
    ["facebook.com/acme", "https://facebook.com/acme"],
    ["www.facebook.com/acme/", "https://www.facebook.com/acme/"],
    ["https://facebook.com/acme", "https://facebook.com/acme"],
    ["http://facebook.com/acme", "http://facebook.com/acme"],
    ["HTTPS://facebook.com/acme", "https://facebook.com/acme"],
  ])("turns %j into %s", (value, expected) => {
    expect(socialProfileUrl(value, "facebook.com")).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "   ",
    "Acme Store",
    "https://facebook.com/",
    "javascript:alert(1)//",
    "ftp://facebook.com/acme",
  ])("drops %j", (value) => {
    expect(socialProfileUrl(value, "facebook.com")).toBeNull();
  });
});

describe("twitterHandle", () => {
  it.each([
    ["acme", "@acme"],
    ["@acme", "@acme"],
    [" acme_shop ", "@acme_shop"],
    ["x.com/acme", "@acme"],
    ["https://twitter.com/acme", "@acme"],
    ["https://x.com/acme/", "@acme"],
    ["https://x.com/acme?lang=en", "@acme"],
    ["https://x.com/acme/status/123", "@acme"],
    ["https://x.com/@acme", "@acme"],
    ["HTTPS://x.com/acme", "@acme"],
  ])("turns %j into %s", (value, expected) => {
    expect(twitterHandle(value)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    "   ",
    "@",
    "acme store",
    "acme.store",
    "a_username_too_long",
    "https://x.com/",
  ])("drops %j", (value) => {
    expect(twitterHandle(value)).toBeNull();
  });
});

describe("buildOrganizationJsonLd", () => {
  it("omits optional fields the store does not set", () => {
    const schema = buildOrganizationJsonLd(baseStore);

    expect(schema.name).toBe("Acme");
    expect(schema).not.toHaveProperty("logo");
    expect(schema).not.toHaveProperty("sameAs");
    expect(schema).not.toHaveProperty("contactPoint");
  });

  it("builds profile URLs from handles and keeps full URLs", () => {
    const schema = buildOrganizationJsonLd({
      ...baseStore,
      facebook: "acme",
      twitter: "@acme",
      instagram: "https://instagram.com/acme.store",
    });

    expect(schema.sameAs).toEqual([
      "https://facebook.com/acme",
      "https://x.com/acme",
      "https://instagram.com/acme.store",
    ]);
  });

  it("adds a protocol to a profile URL typed without one", () => {
    const schema = buildOrganizationJsonLd({
      ...baseStore,
      facebook: "facebook.com/acme",
      instagram: "instagram.com/acme",
    });

    expect(schema.sameAs).toEqual([
      "https://facebook.com/acme",
      "https://instagram.com/acme",
    ]);
  });

  it("leaves out social values that are not a handle or profile URL", () => {
    const schema = buildOrganizationJsonLd({
      ...baseStore,
      facebook: "Acme Store",
      twitter: "  ",
    });

    expect(schema).not.toHaveProperty("sameAs");
  });

  it("leaves out an X handle that is not a valid X username", () => {
    const schema = buildOrganizationJsonLd({
      ...baseStore,
      twitter: "acme.store",
      instagram: "acme.store",
    });

    expect(schema.sameAs).toEqual(["https://instagram.com/acme.store"]);
  });

  it("includes the logo and support email", () => {
    const schema = buildOrganizationJsonLd({
      ...baseStore,
      logo_url: "https://cdn.example.com/logo.png",
      customer_support_email: "help@example.com",
    });

    expect(schema.logo).toBe("https://cdn.example.com/logo.png");
    expect(schema.contactPoint).toEqual({
      "@type": "ContactPoint",
      email: "help@example.com",
      contactType: "customer service",
    });
  });
});

function price(amount: string | null, currency: "USD" | null = "USD"): Price {
  return {
    id: "price_1",
    currency,
    amount,
    compare_at_amount: null,
    amount_in_cents: null,
    compare_at_amount_in_cents: null,
    display_amount: null,
    display_compare_at_amount: null,
    price_list_id: null,
  };
}

function variant(overrides: Partial<Variant>): Variant {
  return {
    id: "variant_1",
    product_id: "prod_1",
    sku: null,
    options_text: "",
    track_inventory: true,
    media_count: 0,
    preorder_ships_at: null,
    thumbnail_url: null,
    purchasable: true,
    in_stock: true,
    backorderable: false,
    preorder: false,
    weight: null,
    height: null,
    width: null,
    depth: null,
    weight_unit: "lb",
    dimensions_unit: "in",
    minimum_order_quantity: 1,
    order_multiple: 1,
    purchase_unit: "each",
    units_per_carton: null,
    price: price("10.00"),
    original_price: null,
    seller_id: null,
    option_values: [],
    ...overrides,
  } as Variant;
}

const baseProduct = {
  id: "prod_1",
  name: "Trail Tee",
  slug: "trail-tee",
  description: "<p>Soft cotton tee.</p>",
  thumbnail_url: null,
  purchasable: true,
  in_stock: true,
  price: price("25.00"),
  default_variant: variant({ id: "variant_default", sku: "TEE" }),
  media: [],
} as unknown as Product;

const productUrl = "https://shop.example/us/en/products/trail-tee";

describe("buildProductJsonLd", () => {
  it("describes a product without variants with a single Offer", () => {
    expect(buildProductJsonLd(baseProduct, productUrl)).toEqual({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Trail Tee",
      url: productUrl,
      description: "Soft cotton tee.",
      sku: "TEE",
      offers: {
        "@type": "Offer",
        url: productUrl,
        priceCurrency: "USD",
        price: "10.00",
        availability: "https://schema.org/InStock",
      },
    });
  });

  it("prices the Offer from the variant the page shows first", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        default_variant: undefined,
        variants: [variant({ sku: "TEE-S", price: price("12.00") })],
      },
      productUrl,
    );

    expect(schema["@type"]).toBe("Product");
    expect(schema.sku).toBe("TEE-S");
    expect(schema.offers).toMatchObject({ "@type": "Offer", price: "12.00" });
  });

  it("reads a single variant's stock, not the product's", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        default_variant: undefined,
        variants: [variant({ in_stock: false })],
      },
      productUrl,
    );

    expect(schema.offers).toMatchObject({
      availability: "https://schema.org/OutOfStock",
    });
  });

  it("gives a reduced price the amount the page strikes through", () => {
    const reduced = (overrides: Partial<Variant>) =>
      buildProductJsonLd(
        { ...baseProduct, default_variant: variant(overrides) },
        productUrl,
      ).offers;

    expect(
      reduced({ price: price("8.00"), original_price: price("10.00") }),
    ).toEqual({
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "USD",
      price: "8.00",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceType: "https://schema.org/StrikethroughPrice",
        price: "10.00",
        priceCurrency: "USD",
      },
      availability: "https://schema.org/InStock",
    });
    expect(
      reduced({ price: { ...price("8.00"), compare_at_amount: "12.00" } }),
    ).toMatchObject({ priceSpecification: { price: "12.00" } });
    // Not reduced: an original price at or below the price is not struck.
    expect(
      reduced({ price: price("8.00"), original_price: price("8.00") }),
    ).not.toHaveProperty("priceSpecification");
  });

  it("adds a GTIN, weight and dimensions from the variant", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        default_variant: variant({
          sku: "TEE",
          barcode: "4006381333931",
          weight: 0.25,
          weight_unit: "kg",
          height: 2,
          width: 30,
          depth: 0,
          dimensions_unit: "cm",
        }),
      },
      productUrl,
    );

    expect(schema).toMatchObject({
      gtin: "4006381333931",
      weight: { "@type": "QuantitativeValue", value: 0.25, unitCode: "KGM" },
      height: { "@type": "QuantitativeValue", value: 2, unitCode: "CMT" },
      width: { "@type": "QuantitativeValue", value: 30, unitCode: "CMT" },
    });
    // Spree stores 0 for a measurement nobody entered.
    expect(schema).not.toHaveProperty("depth");
  });

  it("leaves out a barcode that is not a valid GTIN", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        default_variant: variant({ barcode: "4006381333932" }),
      },
      productUrl,
    );

    expect(schema).not.toHaveProperty("gtin");
  });

  it("describes a product with variants as a ProductGroup", () => {
    const red = {
      option_type_name: "color",
      option_type_label: "Color",
      label: "Red",
    };
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        custom_fields: [customField({})],
        media: [
          {
            original_url: "https://cdn.example/tee.jpg",
            variant_ids: [],
          },
          {
            original_url: "https://cdn.example/tee-s.jpg",
            variant_ids: ["variant_s"],
          },
        ] as unknown as Product["media"],
        variants: [
          variant({
            id: "variant_s",
            sku: "TEE-S",
            barcode: "036000291452",
            weight: 0.4,
            weight_unit: "lb",
            option_values: [
              {
                option_type_name: "size",
                option_type_label: "Size",
                label: "S",
              },
              red,
            ] as Variant["option_values"],
            price: price("8.00"),
            original_price: price("10.00"),
          }),
          variant({
            id: "variant_l",
            sku: "TEE-L",
            barcode: "INTERNAL-7",
            options_text: "Size: L",
            option_values: [
              {
                option_type_name: "fit",
                option_type_label: "Fit",
                label: "Loose",
              },
            ] as Variant["option_values"],
            thumbnail_url: "https://cdn.example/tee-l-thumb.jpg",
            price: price("27.00"),
            in_stock: false,
            purchasable: false,
          }),
          variant({ id: "variant_xl", sku: "TEE-XL", price: price(null) }),
          variant({ id: "variant_free", sku: "FREE", price: price("0.00") }),
        ],
      },
      productUrl,
    );

    expect(schema).toEqual({
      "@context": "https://schema.org",
      "@type": "ProductGroup",
      name: "Trail Tee",
      url: productUrl,
      description: "Soft cotton tee.",
      brand: { "@type": "Brand", name: "Acme" },
      image: ["https://cdn.example/tee.jpg", "https://cdn.example/tee-s.jpg"],
      productGroupID: "prod_1",
      variesBy: ["https://schema.org/color", "https://schema.org/size"],
      hasVariant: [
        {
          "@type": "Product",
          name: "Trail Tee (Size: S, Color: Red)",
          url: `${productUrl}?variant=variant_s`,
          sku: "TEE-S",
          image: ["https://cdn.example/tee-s.jpg"],
          size: "S",
          color: "Red",
          gtin: "036000291452",
          weight: { "@type": "QuantitativeValue", value: 0.4, unitCode: "LBR" },
          offers: {
            "@type": "Offer",
            url: `${productUrl}?variant=variant_s`,
            priceCurrency: "USD",
            price: "8.00",
            priceSpecification: {
              "@type": "UnitPriceSpecification",
              priceType: "https://schema.org/StrikethroughPrice",
              price: "10.00",
              priceCurrency: "USD",
            },
            availability: "https://schema.org/InStock",
          },
        },
        {
          "@type": "Product",
          name: "Trail Tee (Fit: Loose)",
          url: `${productUrl}?variant=variant_l`,
          sku: "TEE-L",
          image: ["https://cdn.example/tee-l-thumb.jpg"],
          offers: {
            "@type": "Offer",
            url: `${productUrl}?variant=variant_l`,
            priceCurrency: "USD",
            price: "27.00",
            availability: "https://schema.org/OutOfStock",
          },
        },
      ],
    });
  });

  it("gives a variant the product's images when it has none of its own", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        thumbnail_url: "https://cdn.example/thumb.jpg",
        variants: [variant({ id: "variant_s" }), variant({ id: "variant_m" })],
      },
      productUrl,
    );

    expect(schema).not.toHaveProperty("variesBy");
    expect(schema.hasVariant).toEqual([
      expect.objectContaining({
        name: "Trail Tee",
        image: ["https://cdn.example/thumb.jpg"],
      }),
      expect.objectContaining({ url: `${productUrl}?variant=variant_m` }),
    ]);
  });

  it("names in variesBy only what the listed variants carry", () => {
    const option = (name: string, label: string) => ({
      option_type_name: name,
      option_type_label: name,
      label,
    });
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        variants: [
          variant({
            id: "variant_red",
            option_values: [
              option("Colour", "Red"),
              option("Color", "Crimson"),
            ] as Variant["option_values"],
          }),
          // Free, so left out: its material is not a listed variant's.
          variant({
            id: "variant_sample",
            price: price("0.00"),
            option_values: [
              option("Material", "Wool"),
            ] as Variant["option_values"],
          }),
        ],
      },
      productUrl,
    );

    expect(schema.variesBy).toEqual(["https://schema.org/color"]);
    expect(schema.hasVariant).toEqual([
      expect.objectContaining({ color: "Red" }),
    ]);
  });

  it("emits no Offer for a free product", () => {
    const free = variant({ price: price("0.00") });
    for (const product of [
      { ...baseProduct, default_variant: free },
      { ...baseProduct, default_variant: free, variants: [free, free] },
    ]) {
      const schema = buildProductJsonLd(product, productUrl);
      expect(schema["@type"]).toBe("Product");
      expect(schema).not.toHaveProperty("offers");
    }
  });

  it("encodes the variant id in its link", () => {
    expect(variantUrl(productUrl, "variant a&b")).toBe(
      `${productUrl}?variant=variant%20a%26b`,
    );
  });

  it("emits a plain Product without an Offer when nothing has a price", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        price: price(null),
        default_variant: variant({ price: price(null) }),
        variants: [
          variant({ price: price(null) }),
          variant({ price: price(null) }),
        ],
      },
      productUrl,
    );

    expect(schema["@type"]).toBe("Product");
    expect(schema).not.toHaveProperty("offers");
  });

  it("keeps a ProductGroup with the only priced variant", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        price: price(null),
        variants: [
          variant({ id: "variant_s", price: price(null) }),
          variant({ id: "variant_m", sku: "TEE-M", options_text: "Size: M" }),
          variant({ id: "variant_l", price: price("0.00") }),
        ],
      },
      productUrl,
    );

    expect(schema["@type"]).toBe("ProductGroup");
    expect(schema.hasVariant).toEqual([
      expect.objectContaining({ name: "Trail Tee (Size: M)", sku: "TEE-M" }),
    ]);
  });

  it("emits no brand without a brand field, and never gtin or rating", () => {
    const schema = buildProductJsonLd(baseProduct, productUrl);

    for (const key of ["brand", "gtin", "mpn", "aggregateRating", "review"]) {
      expect(schema).not.toHaveProperty(key);
    }
  });

  it.each([
    ["custom.brand", "Acme"],
    ["details.brand", "Acme"],
    ["brand", "Acme"],
  ])("reads the brand from the %s custom field", (key, name) => {
    const schema = buildProductJsonLd(
      { ...baseProduct, custom_fields: [customField({ key })] },
      productUrl,
    );

    expect(schema.brand).toEqual({ "@type": "Brand", name });
  });
});

describe("gtinFromBarcode", () => {
  it.each([
    "96385074", // GTIN-8
    "036000291452", // GTIN-12 (UPC-A)
    "4006381333931", // GTIN-13 (EAN-13)
    "00012345600012", // GTIN-14
    " 4006381333931 ",
    "00000096385074", // a GTIN-8 padded to 14 digits
  ])("accepts %j", (barcode) => {
    expect(gtinFromBarcode(barcode)).toBe(barcode.trim());
  });

  it.each([
    null,
    undefined,
    "",
    "4006381333932", // wrong check digit
    "400638133393", // 12 digits, wrong check digit
    "1234567", // too short
    "12345678901", // 11 digits
    "123456789012345", // 15 digits
    "40063813-3393",
    "SKU-123",
    "00000000", // a placeholder, though its check digit is valid
    "0000000000000",
    "00000020000004", // an in-store GTIN-8 padded to 14 digits
    "000020000004", // the same, padded to 12
    // Restricted circulation numbers (in-store codes), though their check digits are valid
    "2000000000008",
    "400000000008",
    "01234565",
    "20000004",
  ])("rejects %j", (barcode) => {
    expect(gtinFromBarcode(barcode)).toBeNull();
  });
});

function customField(overrides: Partial<CustomField>): CustomField {
  return {
    id: "cf_1",
    label: "Brand",
    field_type: "short_text",
    key: "custom.brand",
    value: "Acme",
    display_value: "Acme",
    ...overrides,
  };
}

describe("productBrand", () => {
  const brandOf = (custom_fields?: CustomField[]) =>
    productBrand({ custom_fields });

  it("trims the value and accepts long text", () => {
    expect(
      brandOf([customField({ field_type: "long_text", value: "  Acme \n" })]),
    ).toBe("Acme");
  });

  it("prefers custom.brand over a brand in another namespace", () => {
    expect(
      brandOf([
        customField({ key: "details.brand", value: "Other" }),
        customField({ key: "custom.brand", value: "Acme" }),
      ]),
    ).toBe("Acme");
  });

  it("takes the first usable brand when custom.brand has no value", () => {
    expect(
      brandOf([
        customField({ key: "custom.brand", value: " " }),
        customField({ key: "details.brand", value: "Other" }),
        customField({ key: "specs.brand", value: "Third" }),
      ]),
    ).toBe("Other");
  });

  it.each([
    ["no custom fields", undefined],
    ["an empty list", []],
    ["no brand field", [customField({ key: "custom.material" })]],
    ["a blank value", [customField({ value: "" })]],
    ["a whitespace value", [customField({ value: "  \t " })]],
    ["a null value", [customField({ value: null })]],
    ["a number field", [customField({ field_type: "number", value: 42 })]],
    [
      "a number field holding text",
      [customField({ field_type: "number", value: "42" })],
    ],
    [
      "a rich text field",
      [customField({ field_type: "rich_text", value: "<p>Acme</p>" })],
    ],
    ["a boolean field", [customField({ field_type: "boolean", value: true })]],
    [
      "a json field",
      [customField({ field_type: "json", value: { name: "Acme" } })],
    ],
    [
      "a key ending in brand_story",
      [customField({ key: "custom.brand_story" })],
    ],
    ["a key ending in subbrand", [customField({ key: "custom.subbrand" })]],
    ["a namespace named brand", [customField({ key: "brand.name" })]],
  ])("is null for %s", (_case, fields) => {
    expect(brandOf(fields as CustomField[] | undefined)).toBeNull();
  });

  it("leaves brand out of the JSON-LD when there is none", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        custom_fields: [customField({ field_type: "rich_text" })],
      },
      productUrl,
    );

    expect(schema).not.toHaveProperty("brand");
  });
});

describe("buildWebSiteJsonLd", () => {
  it("points the SearchAction at the product listing's search", () => {
    expect(
      buildWebSiteJsonLd({ name: "Acme" }, "/us/en", "shop.example"),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Acme",
      url: "https://shop.example/us/en",
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate:
            "https://shop.example/us/en/products?q={search_term_string}",
        },
        "query-input": "required name=search_term_string",
      },
    });
  });
});

describe("buildItemListJsonLd", () => {
  it("numbers the listed products from 1 with their canonical URLs", () => {
    expect(
      buildItemListJsonLd(
        [
          { name: "Trail Tee", slug: "trail-tee" },
          { name: "Rain Jacket", slug: "rain-jacket" },
        ],
        "/us/en",
        "https://shop.example/",
      ),
    ).toEqual({
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          url: "https://shop.example/us/en/products/trail-tee",
          name: "Trail Tee",
        },
        {
          "@type": "ListItem",
          position: 2,
          url: "https://shop.example/us/en/products/rain-jacket",
          name: "Rain Jacket",
        },
      ],
    });
  });

  it("is an empty list for a page without products", () => {
    expect(
      buildItemListJsonLd([], "/us/en", "https://shop.example"),
    ).toMatchObject({ itemListElement: [] });
  });
});
