import type { CustomField, Price, Product, Store, Variant } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  buildItemListJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  productBrand,
  socialProfileUrl,
  twitterHandle,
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
        price: "25.00",
        availability: "https://schema.org/InStock",
      },
    });
  });

  it("keeps the single Offer for a product with one variant", () => {
    const schema = buildProductJsonLd(
      { ...baseProduct, variants: [variant({ sku: "TEE-S" })] },
      productUrl,
    );

    expect(schema.offers).toMatchObject({ "@type": "Offer", price: "25.00" });
  });

  it("lists one Offer per priced variant with its own SKU and stock", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        variants: [
          variant({ sku: "TEE-S", options_text: "Size: S" }),
          variant({
            sku: "TEE-L",
            options_text: "Size: L",
            price: price("27.00"),
            in_stock: false,
            purchasable: false,
          }),
          variant({ sku: "TEE-XL", price: price(null) }),
          variant({ sku: "TEE-SAMPLE", price: price("0.00") }),
        ],
      },
      productUrl,
    );

    expect(schema.offers).toEqual([
      {
        "@type": "Offer",
        url: productUrl,
        name: "Size: S",
        sku: "TEE-S",
        priceCurrency: "USD",
        price: "10.00",
        availability: "https://schema.org/InStock",
      },
      {
        "@type": "Offer",
        url: productUrl,
        name: "Size: L",
        sku: "TEE-L",
        priceCurrency: "USD",
        price: "27.00",
        availability: "https://schema.org/OutOfStock",
      },
    ]);
  });

  it("emits no offer when nothing has a price", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        price: price(null),
        variants: [
          variant({ price: price(null) }),
          variant({ price: price(null) }),
        ],
      },
      productUrl,
    );

    expect(schema).not.toHaveProperty("offers");
  });

  it("keeps the only priced variant's Offer when the others have no price", () => {
    const schema = buildProductJsonLd(
      {
        ...baseProduct,
        price: price(null),
        variants: [
          variant({ sku: "TEE-S", price: price(null) }),
          variant({ sku: "TEE-M", options_text: "Size: M" }),
          variant({ sku: "TEE-L", price: price("0.00") }),
        ],
      },
      productUrl,
    );

    expect(schema.offers).toEqual({
      "@type": "Offer",
      url: productUrl,
      name: "Size: M",
      sku: "TEE-M",
      priceCurrency: "USD",
      price: "10.00",
      availability: "https://schema.org/InStock",
    });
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
