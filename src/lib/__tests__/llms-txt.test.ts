import { describe, expect, it } from "vitest";
import { buildLlmsTxt, type LlmsTxtData } from "@/lib/llms-txt";

const emptyData: LlmsTxtData = {
  store: { name: "Acme", meta_description: null },
  homeUrl: "https://shop.example/us/en",
  marketplace: false,
  categories: [],
  policies: [],
  sitemapUrls: [],
};

describe("buildLlmsTxt", () => {
  it("lists the store's summary, Markdown pages, categories, policies and sitemap", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      store: {
        name: "Acme",
        meta_description: "Outdoor gear,\n<b>made</b> to last.",
      },
      categories: [
        { name: "Women", permalink: "women" },
        { name: "Men", permalink: "men" },
      ],
      policies: [
        { name: "Returns Policy", slug: "returns-policy" },
        { name: "Shipping Policy", slug: "shipping-policy" },
      ],
      sitemapUrls: ["https://shop.example/sitemap/0.xml"],
    });

    expect(text).toBe(`# Acme

> Outdoor gear, made to last.

Product and category pages are also available as Markdown: add \`.md\` to the page's URL.

## Shop

- [Home](https://shop.example/us/en)
- [All products](https://shop.example/us/en/products)
- [Search](https://shop.example/us/en/products?q=): add the search terms to the \`q\` parameter
- [Collections](https://shop.example/us/en/collections)

## Categories

- [Women](https://shop.example/us/en/c/women.md)
- [Men](https://shop.example/us/en/c/men.md)

## Policies

- [Returns Policy](https://shop.example/us/en/policies/returns-policy)
- [Shipping Policy](https://shop.example/us/en/policies/shipping-policy)

## Sitemaps

- [Sitemap](https://shop.example/sitemap/0.xml)
`);
  });

  it("is still a valid file with no Store API data", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      store: { name: "Spree Store", meta_description: null },
      homeUrl: "/us/en",
    });

    expect(text).toBe(`# Spree Store

Product and category pages are also available as Markdown: add \`.md\` to the page's URL.

## Shop

- [Home](/us/en)
- [All products](/us/en/products)
- [Search](/us/en/products?q=): add the search terms to the \`q\` parameter
- [Collections](/us/en/collections)
`);
  });

  it("lists sellers on a marketplace and numbers sitemap parts", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      marketplace: true,
      sitemapUrls: [
        "https://shop.example/sitemap/0.xml",
        "https://shop.example/sitemap/1.xml",
      ],
    });

    expect(text).toContain("- [Sellers](https://shop.example/us/en/sellers)");
    expect(text).toContain(
      "- [Sitemap, part 1](https://shop.example/sitemap/0.xml)\n- [Sitemap, part 2](https://shop.example/sitemap/1.xml)",
    );
  });

  it("keeps store-provided names and paths from breaking Markdown links", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      categories: [{ name: "Sale [50%]\nnow", permalink: "sale (old)" }],
    });

    expect(text).toContain(
      "- [Sale \\[50%\\] now](https://shop.example/us/en/c/sale%20%28old%29.md)",
    );
  });
});
