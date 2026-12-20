import { describe, expect, it } from "vitest";
import {
  acceptsMarkdown,
  compileRewriteSource,
  createMarkdownRouter,
} from "../negotiation";

describe("acceptsMarkdown", () => {
  it.each([
    "text/markdown",
    "TEXT/Markdown; charset=utf-8",
    "text/markdown, text/html;q=0.9, */*;q=0.8",
    "text/html, text/markdown",
    "text/plain;q=0.5, text/markdown;q=0.4",
    "text/markdown;q=0.5, */*",
  ])("is true for %j", (accept) => {
    expect(acceptsMarkdown(accept)).toBe(true);
  });

  it.each([
    null,
    "",
    "*/*",
    "text/*",
    // Chrome, Firefox and Safari page loads
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "text/markdown;q=0",
    "text/markdown; q=0.000",
    "text/markdown;q=abc",
    "text/html, text/markdown;q=0.5",
    "text/x-markdown",
  ])("is false for %j", (accept) => {
    expect(acceptsMarkdown(accept)).toBe(false);
  });
});

describe("createMarkdownRouter", () => {
  const route = createMarkdownRouter([
    {
      source: "/:country/:locale/products/:slug.md",
      destination: "/api/markdown/:country/:locale/products/:slug",
    },
    {
      source: "/:country/:locale/c/:permalink+.md",
      destination: "/api/markdown/:country/:locale/c/:permalink+",
    },
    { source: "/:path*.md", destination: "/api/markdown/:path*" },
  ]);

  it("returns null for syntax it does not support", () => {
    expect(compileRewriteSource("/:path*.md")).toBeNull();
    expect(compileRewriteSource("/:slug(\\d+).md")).toBeNull();
  });

  it("routes pages to their handlers and skips rewrites it cannot read", () => {
    expect(route("/us/en/products/trail-tee")).toBe(
      "/api/markdown/us/en/products/trail-tee",
    );
    expect(route("/us/en/c/men/t-shirts")).toBe(
      "/api/markdown/us/en/c/men/t-shirts",
    );
    expect(route("/US/EN/Products/Trail-Tee")).toBeNull();
    expect(route("/us/en/cart")).toBeNull();
  });
});
