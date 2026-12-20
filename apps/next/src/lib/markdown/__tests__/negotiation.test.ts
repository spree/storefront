// @vitest-environment node

import { compileRewriteSource } from "@spree/storefront/markdown";
import {
  getRewrittenUrl,
  unstable_getResponseFromNextConfig,
} from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { markdownDestinationFor } from "@/lib/markdown/negotiation";
import { MARKDOWN_REWRITES } from "@/lib/markdown/rewrites";

const nextConfig = {
  async rewrites() {
    return { beforeFiles: MARKDOWN_REWRITES, afterFiles: [], fallback: [] };
  },
};

/** Where Next.js itself routes a page's `.md` URL. */
async function nextDestinationFor(path: string): Promise<string | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://shop.example${path}.md`,
    nextConfig,
  });
  const url = getRewrittenUrl(response);
  return url ? new URL(url).pathname : null;
}

describe("markdownDestinationFor", () => {
  it("compiles every MARKDOWN_REWRITES source", () => {
    for (const { source } of MARKDOWN_REWRITES) {
      expect(compileRewriteSource(source), source).not.toBeNull();
    }
  });

  // Each path is checked against Next.js's own routing of its `.md` URL, so
  // a page added to MARKDOWN_REWRITES is negotiated the same way.
  it.each([
    "/us/en/products/trail-tee",
    "/de/de/products/caf%C3%A9",
    "/us/en/c/men",
    "/us/en/c/men/t-shirts/basics",
    "/US/EN/Products/Trail-Tee",
    "/us/en",
    "/us/en/products",
    "/us/en/products/trail-tee/reviews",
    "/us/en/c",
    "/us/en/wholesale/products/trail-tee",
    "/products/trail-tee",
    "/us/en/account/orders",
  ])("routes %s as Next.js routes its .md URL", async (path) => {
    expect(markdownDestinationFor(path)).toBe(await nextDestinationFor(path));
  });

  it("routes product and category pages to their handlers", () => {
    expect(markdownDestinationFor("/us/en/products/trail-tee")).toBe(
      "/api/markdown/us/en/products/trail-tee",
    );
    expect(markdownDestinationFor("/us/en/c/men/t-shirts")).toBe(
      "/api/markdown/us/en/c/men/t-shirts",
    );
    expect(markdownDestinationFor("/us/en/cart")).toBeNull();
  });
});
