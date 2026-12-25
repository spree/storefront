// @vitest-environment node
import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { MARKDOWN_REWRITES } from "@/lib/markdown/rewrites";

const nextConfig = {
  async rewrites() {
    return { beforeFiles: [], afterFiles: MARKDOWN_REWRITES, fallback: [] };
  },
};

async function rewrittenUrl(path: string): Promise<string | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://shop.example${path}`,
    nextConfig,
  });
  return getRewrittenUrl(response);
}

describe("MARKDOWN_REWRITES", () => {
  it("routes a product page's .md URL to its Markdown handler", async () => {
    expect(await rewrittenUrl("/de/de/products/trail-tee.md")).toBe(
      "https://shop.example/api/markdown/de/de/products/trail-tee",
    );
  });

  it("routes a nested category page's .md URL to its Markdown handler", async () => {
    expect(await rewrittenUrl("/us/en/c/men/t-shirts.md")).toBe(
      "https://shop.example/api/markdown/us/en/c/men/t-shirts",
    );
  });

  it.each([
    ["/us/en.md", "/api/markdown/us/en"],
    ["/us/en/products.md", "/api/markdown/us/en/products"],
    ["/us/en/collections.md", "/api/markdown/us/en/collections"],
    [
      "/us/en/collections/summer-sale.md",
      "/api/markdown/us/en/collections/summer-sale",
    ],
    [
      "/us/en/policies/returns-policy.md",
      "/api/markdown/us/en/policies/returns-policy",
    ],
  ])("routes %s to its Markdown handler", async (path, destination) => {
    expect(await rewrittenUrl(path)).toBe(`https://shop.example${destination}`);
  });

  it.each([
    ["/us/en/c/men.md?page=2", "/api/markdown/us/en/c/men?page=2"],
    [
      "/us/en/products.md?q=red+tee&page=3",
      "/api/markdown/us/en/products?q=red+tee&page=3",
    ],
    [
      "/us/en/collections/summer-sale.md?page=2",
      "/api/markdown/us/en/collections/summer-sale?page=2",
    ],
    ["/us/en/collections.md?page=2", "/api/markdown/us/en/collections?page=2"],
  ])("carries the query string of %s through", async (path, destination) => {
    expect(await rewrittenUrl(path)).toBe(`https://shop.example${destination}`);
  });

  it.each([
    // A product or collection named like the listing stays a single record.
    ["/us/en/products/products.md", "/api/markdown/us/en/products/products"],
    [
      "/us/en/collections/collections.md",
      "/api/markdown/us/en/collections/collections",
    ],
  ])("keeps %s on its record's handler", async (path, destination) => {
    expect(await rewrittenUrl(path)).toBe(`https://shop.example${destination}`);
  });

  it.each([
    "/us/en/products",
    "/us/en/collections",
    "/us/en/policies/returns-policy",
    "/us/en/collections/summer-sale/extra.md",
    "/us/en/policies.md",
    "/us/en/products/trail-tee",
    "/us/en/c/men",
    "/us/en/wholesale/products/trail-tee.md",
    "/us/en/products/trail-tee.md/reviews",
    "/us/en",
    "/us.md",
    "/llms.txt",
  ])("leaves %s alone", async (path) => {
    expect(await rewrittenUrl(path)).toBeNull();
  });
});
