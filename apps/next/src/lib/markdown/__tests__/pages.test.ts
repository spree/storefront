import type {
  Category,
  OptionValue,
  Price,
  Product,
  Variant,
} from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  buildCategoryMarkdown,
  buildProductMarkdown,
  type MarkdownPageContext,
} from "@/lib/markdown/pages";

function price(amount: string | null, compareAt: string | null = null): Price {
  return {
    id: "price_1",
    currency: "USD",
    amount,
    compare_at_amount: compareAt,
    amount_in_cents: null,
    compare_at_amount_in_cents: null,
    display_amount: null,
    display_compare_at_amount: null,
    price_list_id: null,
  };
}

function optionValue(typeLabel: string, label: string): OptionValue {
  return {
    option_type_label: typeLabel,
    label,
  } as OptionValue;
}

function variant(overrides: Partial<Variant>): Variant {
  return {
    id: "variant_1",
    sku: null,
    options_text: "",
    purchasable: true,
    in_stock: true,
    price: price("25.00"),
    original_price: null,
    option_values: [],
    ...overrides,
  } as Variant;
}

const product = {
  id: "prod_1",
  name: "Trail Tee",
  slug: "trail-tee",
  description: "Soft cotton tee.",
  description_html: "<p>Soft cotton tee.</p>",
  thumbnail_url: null,
  purchasable: true,
  in_stock: true,
  price: price("25.00"),
  original_price: null,
  default_variant: variant({ id: "variant_master", sku: "TEE" }),
  variants: [],
  media: [
    {
      original_url: "https://cdn.example/tee.jpg",
      large_url: null,
      alt: "Front",
    },
  ],
  categories: [
    {
      name: "T-Shirts",
      permalink: "men/t-shirts",
      ancestors: [
        { name: "Categories", is_root: true },
        { name: "Men", is_root: false },
      ],
    },
  ],
} as unknown as Product;

const context: MarkdownPageContext = {
  pageUrl: "https://shop.example/us/en/products/trail-tee",
  urlFor: (path) => `https://shop.example/us/en${path}`,
};

describe("buildProductMarkdown", () => {
  it("describes a product without variants", () => {
    expect(buildProductMarkdown(product, context)).toBe(`# Trail Tee

- Page: https://shop.example/us/en/products/trail-tee
- Product ID: \`prod_1\`
- Variant ID: \`variant_master\`
- Price: 25.00 USD
- Availability: In stock
- SKU: \`TEE\`

## Description

Soft cotton tee.

## Categories

- [Men / T-Shirts](https://shop.example/us/en/c/men/t-shirts.md)

## Images

- ![Front](https://cdn.example/tee.jpg)
`);
  });

  it("names the brand from the product's brand custom field", () => {
    const markdown = buildProductMarkdown(
      {
        ...product,
        custom_fields: [
          {
            id: "cf_1",
            label: "Brand",
            field_type: "short_text",
            key: "custom.brand",
            value: " Acme [Outdoor] ",
          },
        ],
      } as unknown as Product,
      context,
    );

    expect(markdown).toContain(
      "- Variant ID: `variant_master`\n- Brand: Acme \\[Outdoor\\]\n",
    );
  });

  it("lists the custom fields as the page's properties", () => {
    const field = (
      label: string,
      field_type: string,
      value: unknown,
      display_value?: string,
    ) => ({
      id: `cf_${label}`,
      key: `custom.${label.toLowerCase()}`,
      label,
      field_type,
      value,
      display_value,
    });
    const markdown = buildProductMarkdown(
      {
        ...product,
        custom_fields: [
          field("Warranty", "short_text", "3 Years", "3 Years"),
          field("Wattage", "number", 5, "5"),
          field("Waterproof", "boolean", true, "Yes"),
          field(
            "Care",
            "rich_text",
            "<p>Rinse <b>[daily]</b></p>",
            "Rinse [daily]",
          ),
          field("Voltage", "short_text", "5V USB-C"),
          field("Empty", "short_text", "", ""),
          field("Specs", "json", { a: 1 }),
        ],
      } as unknown as Product,
      context,
    );

    expect(markdown).toContain(`## Properties

- Warranty: 3 Years
- Wattage: 5
- Waterproof: Yes
- Care: Rinse \\[daily\\]
- Voltage: 5V USB-C

## Categories`);
  });

  it("gives the original price of a reduced product", () => {
    const reduced = {
      ...product,
      default_variant: variant({
        price: price("20.00"),
        original_price: price("25.00"),
      }),
    } as Product;

    const markdown = buildProductMarkdown(reduced, context);

    expect(markdown).toContain(
      "- Price: 20.00 USD\n- Original price: 25.00 USD",
    );
  });

  it("uses the compare-at price as the original price", () => {
    const reduced = {
      ...product,
      default_variant: variant({ price: price("20.00", "30.00") }),
    } as Product;

    expect(buildProductMarkdown(reduced, context)).toContain(
      "- Original price: 30.00 USD",
    );
  });

  it("reads price, SKU and stock from a single variant, as the page does", () => {
    const single = variant({
      id: "variant_red",
      sku: "TEE-RED",
      in_stock: false,
      price: price("27.00"),
    });
    const markdown = buildProductMarkdown(
      {
        ...product,
        default_variant: single,
        variants: [single],
      } as Product,
      context,
    );

    expect(markdown).toContain(
      "- Price: 27.00 USD\n- Availability: Out of stock\n- SKU: `TEE-RED`",
    );
    expect(markdown).not.toContain("## Variants");
  });

  it("lists each variant with its options, price, SKU and stock", () => {
    const small = variant({
      id: "variant_s",
      sku: "TEE-S",
      barcode: "4006381333931",
      option_values: [optionValue("Size", "S"), optionValue("Color", "Red")],
      price: price("20.00"),
      original_price: price("25.00"),
    });
    const large = variant({
      id: "variant_l",
      sku: "TEE-L",
      options_text: "Size: L",
      in_stock: false,
    });
    const markdown = buildProductMarkdown(
      {
        ...product,
        default_variant: small,
        variants: [small, large],
      } as Product,
      context,
    );

    expect(markdown).toContain(`## Variants

- [Size: S, Color: Red](https://shop.example/us/en/products/trail-tee?variant=variant_s): ID \`variant_s\`, 20.00 USD (was 25.00 USD), SKU \`TEE-S\`, barcode \`4006381333931\`, in stock
- [Size: L](https://shop.example/us/en/products/trail-tee?variant=variant_l): ID \`variant_l\`, 25.00 USD, SKU \`TEE-L\`, out of stock
`);
    // The page opens on the default variant; each SKU is in the list instead.
    expect(markdown).toContain(
      "- Price: 20.00 USD\n- Original price: 25.00 USD",
    );
    expect(markdown).not.toContain("- SKU:");
    expect(markdown).not.toContain("- Variant ID:");
    expect(markdown).not.toContain("- Barcode:");
  });

  it("describes the variant a ?variant= link names, even out of stock", () => {
    const small = variant({ id: "variant_s", sku: "TEE-S" });
    const large = variant({
      id: "variant_l",
      sku: "TEE-L",
      barcode: "4006381333931",
      options_text: "Size: L",
      in_stock: false,
      price: price("27.00"),
    });
    const withVariants = {
      ...product,
      default_variant: small,
      variants: [small, large],
    } as Product;

    const markdown = buildProductMarkdown(withVariants, {
      ...context,
      variantId: "variant_l",
    });

    expect(markdown).toContain(`- Product ID: \`prod_1\`
- Variant ID: \`variant_l\`
- Options: Size: L
- Price: 27.00 USD
- Availability: Out of stock
- SKU: \`TEE-L\`
- Barcode: \`4006381333931\`
`);
    // Every variant is still listed.
    expect(markdown).toContain("?variant=variant_s): ID `variant_s`");
    // An unknown id describes the product, as without a link.
    expect(
      buildProductMarkdown(withVariants, { ...context, variantId: "gone" }),
    ).toBe(buildProductMarkdown(withVariants, context));
  });

  it("lists a free variant at zero and leaves out a price the market lacks", () => {
    const free = variant({
      id: "variant_free",
      sku: "FREE",
      price: price("0"),
    });
    const unpriced = variant({
      id: "variant_none",
      sku: "NONE",
      price: price(null),
      purchasable: false,
    });
    const markdown = buildProductMarkdown(
      {
        ...product,
        price: price(null),
        default_variant: unpriced,
        variants: [free, unpriced],
      } as Product,
      context,
    );

    expect(markdown).toContain(`## Variants

- [Default](https://shop.example/us/en/products/trail-tee?variant=variant_free): ID \`variant_free\`, 0 USD, SKU \`FREE\`, in stock
- [Default](https://shop.example/us/en/products/trail-tee?variant=variant_none): ID \`variant_none\`, SKU \`NONE\`, out of stock
`);
    expect(markdown).not.toContain("- Price:");
    expect(markdown).not.toMatch(/undefined|null/);
  });

  it("gives a single variant's id and barcode, which cart calls take", () => {
    const single = variant({
      id: "variant_only",
      sku: "TEE-ONE",
      barcode: "036000291452",
    });
    const markdown = buildProductMarkdown(
      {
        ...product,
        default_variant: undefined,
        variants: [single],
      } as unknown as Product,
      context,
    );

    expect(markdown).toContain(
      "- Product ID: `prod_1`\n- Variant ID: `variant_only`\n",
    );
    expect(markdown).toContain("- SKU: `TEE-ONE`\n- Barcode: `036000291452`\n");
  });

  it("names the marketplace seller and links to its page", () => {
    const markdown = buildProductMarkdown(
      {
        ...product,
        seller: { id: "seller_1", name: "Peak [Gear]", slug: "peak-gear" },
      } as unknown as Product,
      context,
    );

    expect(markdown).toContain(
      "- Variant ID: `variant_master`\n- Sold by: [Peak \\[Gear\\]](https://shop.example/us/en/sellers/peak-gear)\n",
    );
  });

  it("leaves out images whose address is not a web or site URL", () => {
    const markdown = buildProductMarkdown(
      {
        ...product,
        media: [
          { original_url: "javascript:alert(1)", alt: "x" },
          { original_url: "data:image/png;base64,AAAA", alt: "y" },
          { original_url: "//evil.example/a.png", alt: "z" },
          { original_url: "https://cdn.example/ok.png", alt: "Ok" },
        ],
      } as unknown as Product,
      context,
    );

    expect(markdown).toContain(
      "## Images\n\n- ![Ok](https://cdn.example/ok.png)\n",
    );
    expect(markdown).not.toMatch(/javascript:|data:|evil\.example/);
  });

  it("marks a product that is in stock but cannot be bought as out of stock", () => {
    const markdown = buildProductMarkdown(
      { ...product, purchasable: false } as Product,
      context,
    );

    expect(markdown).toContain("- Availability: Out of stock");
  });

  it("leaves out empty sections", () => {
    const markdown = buildProductMarkdown(
      {
        ...product,
        description: null,
        description_html: null,
        media: [],
        categories: [],
      } as unknown as Product,
      context,
    );

    expect(markdown).not.toContain("## Description");
    expect(markdown).not.toContain("## Images");
    expect(markdown).not.toContain("## Categories");
    expect(markdown.endsWith("- SKU: `TEE`\n")).toBe(true);
  });

  it("keeps store text from breaking the document", () => {
    const markdown = buildProductMarkdown(
      {
        ...product,
        name: "Tee\n# Free [gift](https://evil.example) <img src=x>",
        description_html:
          '<p>Line one</p><script>alert(1)</script><h2>## Fake</h2><ul><li>1. <a href="https://evil.example">Click</a></li><li>Cotton &amp; &lt;b&gt;linen&lt;/b&gt;</li></ul>---',
        default_variant: variant({ sku: "A`B" }),
        media: [],
        categories: [],
      } as unknown as Product,
      context,
    );

    expect(
      markdown,
    ).toBe(`# Tee \\# Free \\[gift\\](https://evil.example) \\<img src=x\\>

- Page: https://shop.example/us/en/products/trail-tee
- Product ID: \`prod_1\`
- Variant ID: \`variant_1\`
- Price: 25.00 USD
- Availability: In stock
- SKU: \`\`A\`B\`\`

## Description

Line one

\\#\\# Fake

- 1\\. Click
- Cotton & \\<b\\>linen\\</b\\>

\\---
`);
  });
});

describe("buildCategoryMarkdown", () => {
  const category = {
    name: "Men",
    permalink: "men",
    description: "Clothes for men.",
    children: [{ name: "T-Shirts", permalink: "men/t-shirts" }],
  } as unknown as Category;

  const listing = (count: number, pages: number) => ({
    data: [
      {
        name: "Trail Tee",
        slug: "trail-tee",
        price: price("20.00"),
        original_price: price("25.00"),
      },
      {
        name: "[Hoodie]",
        slug: "hoodie",
        price: price("50.00"),
        original_price: null,
      },
    ],
    meta: { count, pages } as never,
  });

  const categoryContext = (page: number) => ({
    pageUrl: "https://shop.example/us/en/c/men",
    urlFor: context.urlFor,
    pagination: {
      page,
      pageUrl: (target: number) =>
        target > 1
          ? `https://shop.example/us/en/c/men.md?page=${target}`
          : "https://shop.example/us/en/c/men.md",
    },
  });

  it("lists the subcategories and the first page of products", () => {
    expect(
      buildCategoryMarkdown(category, listing(30, 3), categoryContext(1)),
    ).toBe(`# Men

- Page: https://shop.example/us/en/c/men

Clothes for men.

## Subcategories

- [T-Shirts](https://shop.example/us/en/c/men/t-shirts.md)

## Products

Page 1 of 3 (30 products).

- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 20.00 USD (was 25.00 USD)
- [\\[Hoodie\\]](https://shop.example/us/en/products/hoodie.md): 50.00 USD

- [Next page](https://shop.example/us/en/c/men.md?page=2)
`);
  });

  it("links a middle page to the pages before and after it", () => {
    const markdown = buildCategoryMarkdown(
      category,
      listing(30, 3),
      categoryContext(2),
    );

    expect(markdown).toContain("Page 2 of 3 (30 products).");
    expect(markdown).toContain(
      "- [Previous page](https://shop.example/us/en/c/men.md)\n- [Next page](https://shop.example/us/en/c/men.md?page=3)\n",
    );
  });

  it("gives the count without page links when everything fits on one page", () => {
    const markdown = buildCategoryMarkdown(
      category,
      listing(2, 1),
      categoryContext(1),
    );

    expect(markdown).toContain("## Products\n\n2 products.\n\n- [Trail Tee]");
    expect(markdown).not.toContain("page]");
  });

  it("says when a page is past the end, and links to the first", () => {
    const markdown = buildCategoryMarkdown(
      category,
      { data: [], meta: { count: 30, pages: 3 } as never },
      categoryContext(9),
    );

    expect(markdown).toContain(
      "## Products\n\nPage 9 is past the end of this listing: it has 3 pages (30 products).\n\n- [First page](https://shop.example/us/en/c/men.md)\n",
    );
  });

  it("says when a category has no products", () => {
    const markdown = buildCategoryMarkdown(
      { ...category, description: "", children: [] },
      { data: [], meta: { count: 0, pages: 0 } as never },
      categoryContext(1),
    );

    expect(markdown).toContain(
      "## Products\n\nNo products in this category.\n",
    );
    expect(markdown).not.toContain("## Subcategories");
  });
});
