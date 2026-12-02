// @vitest-environment node
import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { MARKDOWN_REWRITES } from "@/lib/markdown/rewrites";

const nextConfig = {
  async rewrites() {
    return { beforeFiles: MARKDOWN_REWRITES, afterFiles: [], fallback: [] };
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
    "/us/en/products/trail-tee",
    "/us/en/c/men",
    "/us/en/wholesale/products/trail-tee.md",
    "/us/en/products/trail-tee.md/reviews",
    "/products/trail-tee.md",
    "/llms.txt",
  ])("leaves %s alone", async (path) => {
    expect(await rewrittenUrl(path)).toBeNull();
  });
});
