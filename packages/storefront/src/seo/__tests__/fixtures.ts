import type {
  Category,
  Collection,
  CustomField,
  Market,
  Media,
  OptionValue,
  PaginatedResponse,
  Policy,
  Price,
  Product,
  Store,
  Variant,
} from "@spree/sdk";

// Representative Store API records for the golden-output tests. The goldens
// in `__golden__/` were captured from the storefront's SEO code before it
// moved into this package, so a test that compares against them proves the
// move changed no JSON-LD, metadata, Markdown or llms.txt output.

export function price(
  amount: string | null,
  compareAt: string | null = null,
  currency = "USD",
): Price {
  return {
    id: "price_1",
    currency,
    amount,
    compare_at_amount: compareAt,
    amount_in_cents: null,
    compare_at_amount_in_cents: null,
    display_amount: null,
    display_compare_at_amount: null,
    price_list_id: null,
  } as Price;
}

function optionValue(
  typeName: string,
  typeLabel: string,
  label: string,
): OptionValue {
  return {
    option_type_name: typeName,
    option_type_label: typeLabel,
    label,
  } as OptionValue;
}

function media(id: string, url: string, overrides: Partial<Media> = {}): Media {
  return {
    id,
    original_url: url,
    large_url: `${url}?large`,
    alt: null,
    variant_ids: [],
    ...overrides,
  } as Media;
}

const brandField = {
  id: "cf_1",
  key: "custom.brand",
  label: "Brand",
  field_type: "short_text",
  value: "Northwind",
  display_value: "Northwind",
} as CustomField;

const materialField = {
  id: "cf_2",
  key: "details.material",
  label: "Material",
  field_type: "short_text",
  value: "Organic *cotton*",
  display_value: "Organic *cotton*",
} as CustomField;

export const ancestorCategory = {
  id: "ctg_root",
  name: "Categories",
  permalink: "categories",
  is_root: true,
} as Category;

export const category = {
  id: "ctg_2",
  name: "T-Shirts",
  permalink: "men/t-shirts",
  description: "Tees for every day.\n- Soft\n1. Breathable",
  description_html: "<p>Tees for every day.</p>",
  meta_title: null,
  meta_description: "Shop men's tees.",
  meta_keywords: "tees, shirts",
  image_url: "https://cdn.example/ctg.jpg",
  is_root: false,
  ancestors: [
    ancestorCategory,
    { id: "ctg_1", name: "Men", permalink: "men", is_root: false },
  ],
  children: [
    { id: "ctg_3", name: "Graphic [Tees]", permalink: "men/t-shirts/graphic" },
  ],
} as unknown as Category;

const small = {
  id: "variant_s",
  sku: "TEE-S",
  barcode: "4006381333931",
  options_text: "Size: S, Color: Red",
  purchasable: true,
  in_stock: true,
  price: price("25.00", "30.00"),
  original_price: null,
  weight: "0.2",
  weight_unit: "kg",
  height: 0,
  width: "30",
  depth: null,
  dimensions_unit: "cm",
  thumbnail_url: null,
  option_values: [
    optionValue("size", "Size", "S"),
    optionValue("colour", "Colour", "Red"),
  ],
} as unknown as Variant;

const large = {
  id: "variant_l",
  sku: "TEE-L",
  barcode: "12345",
  options_text: "Size: L, Color: Blue",
  purchasable: false,
  in_stock: false,
  price: price("27.00"),
  original_price: price("32.00"),
  weight: 0,
  weight_unit: "kg",
  height: null,
  width: null,
  depth: null,
  dimensions_unit: "cm",
  thumbnail_url: "https://cdn.example/tee-l-thumb.jpg",
  option_values: [
    optionValue("size", "Size", "L"),
    optionValue("color", "Color", "Blue"),
  ],
} as unknown as Variant;

const unpriced = {
  ...small,
  id: "variant_xl",
  sku: null,
  barcode: null,
  price: price(null),
  option_values: [optionValue("size", "Size", "XL")],
} as unknown as Variant;

/** A product with several variants: a ProductGroup in JSON-LD. */
export const productWithVariants = {
  id: "prod_1",
  name: "Trail Tee",
  slug: "trail-tee",
  description: "<p>Soft <b>cotton</b> tee.</p>",
  description_html:
    "<p>Soft <b>cotton</b> tee.</p><ul><li>Breathable</li><li># Light</li></ul><script>alert(1)</script>",
  meta_title: null,
  meta_description: null,
  meta_keywords: "tee, trail",
  thumbnail_url: "https://cdn.example/thumb.jpg",
  purchasable: true,
  in_stock: true,
  price: price("25.00", "30.00"),
  original_price: null,
  default_variant: null,
  variants: [small, large, unpriced],
  media: [
    media("media_1", "https://cdn.example/tee.jpg", { alt: "Trail Tee front" }),
    media("media_2", "https://cdn.example/tee-red.jpg", {
      variant_ids: ["variant_s"],
    }),
    media("media_3", "javascript:alert(1)"),
  ],
  primary_media: {
    id: "media_1",
    og_image_url: "https://cdn.example/tee-og.jpg",
    original_url: "https://cdn.example/tee.jpg",
    alt: "Trail Tee front",
  },
  custom_fields: [brandField, materialField],
  categories: [category],
  seller: { id: "seller_1", name: "Acme [Outfitters]", slug: "acme" },
} as unknown as Product;

/** A product without variants: a plain Product in JSON-LD. */
export const simpleProduct = {
  id: "prod_2",
  name: "Gift Card",
  slug: "gift-card",
  description: null,
  description_html: null,
  meta_title: "Gift cards",
  meta_description: "Give the gift of choice.",
  meta_keywords: null,
  thumbnail_url: null,
  purchasable: true,
  in_stock: true,
  price: price("50.00"),
  original_price: null,
  default_variant: {
    id: "variant_master",
    sku: "GIFT",
    barcode: null,
    options_text: "",
    option_values: [],
    purchasable: true,
    in_stock: true,
    price: price("50.00"),
    original_price: null,
  },
  variants: [],
  media: [],
  primary_media: null,
  custom_fields: [],
  categories: [],
  seller: null,
} as unknown as Product;

function page<T>(
  data: T[],
  count: number,
  pages: number,
): PaginatedResponse<T> {
  return {
    data,
    meta: {
      page: 1,
      limit: 2,
      count,
      pages,
      from: 1,
      to: data.length,
      in: data.length,
      previous: null,
      next: null,
    },
  } as unknown as PaginatedResponse<T>;
}

export const listedProducts = page(
  [
    {
      name: "Trail Tee",
      slug: "trail-tee",
      price: price("25.00", "30.00"),
      original_price: null,
    },
    {
      name: "Gift *Card*",
      slug: "gift-card",
      price: price("50.00"),
      original_price: null,
    },
  ],
  5,
  3,
);

export const emptyProducts = page<(typeof listedProducts.data)[number]>(
  [],
  5,
  3,
);

export const collection = {
  id: "coll_1",
  name: "Summer Sale",
  permalink: "summer-sale",
  description: "Hot deals for summer days, while they last.",
  description_html: "<p>Hot deals for <em>summer</em> days.</p>",
  meta_title: null,
  meta_description: null,
  meta_keywords: "sale",
  image_url: "https://cdn.example/summer.jpg",
  image_alt: null,
} as unknown as Collection;

export const collections = page(
  [
    collection,
    { name: "New In", permalink: "new-in", description: null },
  ] as Array<Pick<Collection, "name" | "permalink" | "description">>,
  2,
  1,
);

export const policy = {
  name: "Returns",
  body: "Return within 30 days.",
  body_html:
    "<h2>Returns</h2><p>Return within <strong>30</strong> days &amp; get a refund.</p>",
  updated_at: "2026-11-02T10:00:00Z",
} as Pick<Policy, "name" | "body" | "body_html" | "updated_at">;

export const store = {
  id: "store_1",
  name: "Acme  Store",
  seo_title: "Acme — Outdoor gear",
  meta_description: "<p>Outdoor gear\nfor everyone.</p>",
  meta_keywords: "outdoor, gear",
  facebook: "acme",
  twitter: "https://x.com/acme",
  instagram: "instagram.com/acme.store",
  customer_support_email: "help@acme.example",
  logo_url: "https://cdn.example/logo.png",
} as Store;

export const markets = [
  {
    id: "market_us",
    name: "North America",
    currency: "USD",
    default_locale: "en",
    tax_inclusive: false,
    default: true,
    country_codes: ["US", "CA"],
    supported_locales: ["en", "de"],
    countries: [{ iso: "US" }, { iso: "CA" }],
  },
  {
    id: "market_eu",
    name: "Europe",
    currency: "EUR",
    default_locale: "de",
    tax_inclusive: true,
    default: false,
    country_codes: ["DE"],
    supported_locales: ["de"],
    countries: [{ iso: "DE" }],
  },
] as unknown as Market[];
