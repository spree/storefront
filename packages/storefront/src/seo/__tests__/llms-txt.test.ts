import { describe, expect, it } from "vitest";
import { buildLlmsTxt, type LlmsTxtData } from "../llms-txt";

const emptyData: LlmsTxtData = {
  store: { name: "Acme", meta_description: null },
  homeUrl: "https://shop.example/us/en",
  marketplace: false,
  agentEndpoints: true,
  categories: [],
  policies: [],
  otherMarkets: [],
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

Product, category, collection and policy pages and the product listing are also available as Markdown: add \`.md\` to the page's URL.

Markdown listings show one page of products or collections at a time. Add \`?page=2\`, \`?page=3\` and so on for the next ones; each page links to the pages before and after it.

## Shop

- [Home](https://shop.example/us/en)
- [All products](https://shop.example/us/en/products.md)
- [Search](https://shop.example/us/en/products.md?q=): add the search terms to the \`q\` parameter
- [Collections](https://shop.example/us/en/collections.md)

## AI agents

- [MCP server](https://shop.example/mcp): the store's Model Context Protocol endpoint for shopping agents; send JSON-RPC calls with POST
- [UCP profile](https://shop.example/.well-known/ucp): the store's Universal Commerce Protocol profile, which names the MCP server and what it offers

## Categories

- [Women](https://shop.example/us/en/c/women.md)
- [Men](https://shop.example/us/en/c/men.md)

## Policies

- [Returns Policy](https://shop.example/us/en/policies/returns-policy.md)
- [Shipping Policy](https://shop.example/us/en/policies/shipping-policy.md)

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

Product, category, collection and policy pages and the product listing are also available as Markdown: add \`.md\` to the page's URL.

Markdown listings show one page of products or collections at a time. Add \`?page=2\`, \`?page=3\` and so on for the next ones; each page links to the pages before and after it.

## Shop

- [Home](/us/en)
- [All products](/us/en/products.md)
- [Search](/us/en/products.md?q=): add the search terms to the \`q\` parameter
- [Collections](/us/en/collections.md)

## AI agents

- [MCP server](/mcp): the store's Model Context Protocol endpoint for shopping agents; send JSON-RPC calls with POST
- [UCP profile](/.well-known/ucp): the store's Universal Commerce Protocol profile, which names the MCP server and what it offers
`);
  });

  it("keeps the store URL's own path in the MCP server link", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      homeUrl: "https://example.com/shop/us/en",
    });

    expect(text).toContain("- [MCP server](https://example.com/shop/mcp):");
  });

  it("leaves out the AI agents section when the storefront serves no MCP server", () => {
    const text = buildLlmsTxt({ ...emptyData, agentEndpoints: false });

    expect(text).not.toContain("## AI agents");
    expect(text).not.toContain("/mcp");
    expect(text).not.toContain("/.well-known/ucp");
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

  it("names the other markets, with their countries, languages and currency", () => {
    const text = buildLlmsTxt({
      ...emptyData,
      otherMarkets: [
        {
          name: "Europe [EU]",
          homeUrl: "https://shop.example/de/de",
          countries: ["DE", "AT"],
          locales: ["de", "en"],
          currency: "EUR",
        },
        {
          name: "Japan",
          homeUrl: "https://shop.example/jp/ja",
          countries: ["JP"],
          locales: ["ja"],
          currency: null,
        },
      ],
      sitemapUrls: ["https://shop.example/sitemap/0.xml"],
    });

    expect(text).toContain(`## Other markets

The links above are for \`/us/en\`. The store also sells in these markets, each linked to its home page. To reach a page in one of them, put its country and language in place of \`/us/en\`; a translated page can have another address, which that market's Markdown listings link to.

- [Europe \\[EU\\]](https://shop.example/de/de): Germany (de), Austria (at); German (de), English (en); prices in EUR
- [Japan](https://shop.example/jp/ja): Japan (jp); Japanese (ja)

## Sitemaps`);
  });

  it("leaves out the markets section for a single-market store", () => {
    expect(buildLlmsTxt(emptyData)).not.toContain("## Other markets");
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
