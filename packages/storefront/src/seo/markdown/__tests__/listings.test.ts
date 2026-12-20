import type { Price } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  buildCollectionMarkdown,
  buildCollectionsIndexMarkdown,
} from "../collections";
import { buildProductListingMarkdown } from "../products-listing";

const urlFor = (path: string) => `https://shop.example/us/en${path}`;

function pagination(markdownUrl: string, page = 1) {
  return {
    page,
    pageUrl: (target: number) =>
      target > 1 ? `${markdownUrl}?page=${target}` : markdownUrl,
  };
}

const usd = (amount: string) => ({ amount, currency: "USD" }) as Price;

const products = {
  data: [
    {
      name: "Trail Tee",
      slug: "trail-tee",
      price: usd("25.00"),
      original_price: null,
    },
  ],
  meta: { count: 13, pages: 2 } as never,
};

describe("buildCollectionsIndexMarkdown", () => {
  it("lists one page of collections, linked to their Markdown", () => {
    expect(
      buildCollectionsIndexMarkdown(
        {
          data: [
            {
              name: "Summer Sale",
              permalink: "summer-sale",
              description: "Light layers,\nlow prices.",
            },
            { name: "New *In*", permalink: "new-in", description: "" },
          ],
          meta: { count: 26, pages: 2 } as never,
        },
        {
          pageUrl: "https://shop.example/us/en/collections?page=2",
          urlFor,
          pagination: pagination(
            "https://shop.example/us/en/collections.md",
            2,
          ),
        },
      ),
    ).toBe(`# Collections

- Page: https://shop.example/us/en/collections?page=2

Page 2 of 2 (26 collections).

- [Summer Sale](https://shop.example/us/en/collections/summer-sale.md): Light layers, low prices.
- [New \\*In\\*](https://shop.example/us/en/collections/new-in.md)

- [Previous page](https://shop.example/us/en/collections.md)
`);
  });

  it("says when the store has no collections", () => {
    expect(
      buildCollectionsIndexMarkdown(
        { data: [], meta: { count: 0, pages: 0 } as never },
        {
          pageUrl: "https://shop.example/us/en/collections",
          urlFor,
          pagination: pagination("https://shop.example/us/en/collections.md"),
        },
      ),
    ).toContain("This store has no collections.\n");
  });
});

describe("buildCollectionMarkdown", () => {
  const context = {
    pageUrl: "https://shop.example/us/en/collections/summer-sale",
    urlFor,
    pagination: pagination(
      "https://shop.example/us/en/collections/summer-sale.md",
    ),
  };

  it("gives the description and one page of products", () => {
    expect(
      buildCollectionMarkdown(
        {
          name: "Summer Sale",
          description: "Plain",
          description_html: "<p>Light <em>layers</em>.</p>",
        },
        products,
        context,
      ),
    ).toBe(`# Summer Sale

- Page: https://shop.example/us/en/collections/summer-sale

Light layers.

## Products

Page 1 of 2 (13 products).

- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 25.00 USD

- [Next page](https://shop.example/us/en/collections/summer-sale.md?page=2)
`);
  });

  it("says when the collection has no products", () => {
    const markdown = buildCollectionMarkdown(
      { name: "Empty", description: "", description_html: "" },
      { data: [], meta: { count: 0, pages: 0 } as never },
      context,
    );

    expect(markdown).toBe(`# Empty

- Page: https://shop.example/us/en/collections/summer-sale

## Products

No products in this collection.
`);
  });
});

describe("buildProductListingMarkdown", () => {
  const context = {
    pageUrl: "https://shop.example/us/en/products",
    urlFor,
    pagination: pagination("https://shop.example/us/en/products.md"),
  };

  it("lists every product and says how to search", () => {
    expect(
      buildProductListingMarkdown({ kind: "all", products }, context),
    ).toBe(`# All products

- Page: https://shop.example/us/en/products

To search, add the terms to this URL's \`q\` parameter, such as \`?q=linen+shirt\`.

## Products

Page 1 of 2 (13 products).

- [Trail Tee](https://shop.example/us/en/products/trail-tee.md): 25.00 USD

- [Next page](https://shop.example/us/en/products.md?page=2)
`);
  });

  it("escapes the search terms it echoes", () => {
    const markdown = buildProductListingMarkdown(
      {
        kind: "search",
        query: "<img src=x> [link](javascript:x)\n# heading",
        products: { data: [], meta: { count: 0, pages: 0 } as never },
      },
      context,
    );

    expect(markdown).toMatch(
      /^# Search results for \\<img src=x\\> \\\[link\\\]\(javascript:x\) \\# heading\n/,
    );
    expect(markdown).toContain("No products match this search.\n");
    expect(markdown).not.toContain("To search");
  });

  it("says when the terms were too long to search", () => {
    const markdown = buildProductListingMarkdown(
      { kind: "too-long", maxLength: 100 },
      context,
    );

    expect(markdown).toMatch(/^# Search results\n/);
    expect(markdown).toContain(
      "The search terms are longer than 100 characters, so nothing was searched.\n",
    );
  });
});
