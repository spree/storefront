import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkStorefrontResource } = vi.hoisted(() => ({
  checkStorefrontResource: vi.fn(),
}));

vi.mock("@/lib/spree/missing-resource", () => ({
  checkStorefrontResource,
}));

vi.mock("@/lib/store", () => ({
  getDefaultCountry: () => "us",
  getDefaultLocale: () => "en",
}));

import { config, proxy } from "@/proxy";

const REWRITE_HEADER = "x-middleware-rewrite";

describe("proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkStorefrontResource.mockResolvedValue("found");
  });

  it("answers a missing product with the 404 page", async () => {
    checkStorefrontResource.mockResolvedValue("missing");

    const response = await proxy(
      new NextRequest("https://store.example/de/de/products/gone"),
    );

    expect(checkStorefrontResource).toHaveBeenCalledWith("/products/gone", {
      country: "de",
      locale: "de",
    });
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("lets an existing product render", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt"),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.status).toBe(200);
  });

  it("redirects a renamed record to its current path for good", async () => {
    checkStorefrontResource.mockResolvedValue({
      movedTo: "/products/linen-overshirt",
    });

    const response = await proxy(
      new NextRequest(
        "https://store.example/de/de/products/linen-shirt?variant=red",
      ),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe(
      "https://store.example/de/de/products/linen-overshirt?variant=red",
    );
    expect(response.cookies.get("spree_locale")?.value).toBe("de");
  });

  it("marks the missing URL so the 404 page's own requests reach it", async () => {
    checkStorefrontResource.mockResolvedValue("missing");

    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/gone"),
    );

    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("spree_missing_page=1");
    expect(cookie).toContain("Path=/us/en/products/gone");
    // The middleware's country and language cookies survive the rewrite.
    expect(response.cookies.get("spree_country")?.value).toBe("us");
    expect(response.cookies.get("spree_locale")?.value).toBe("en");
  });

  it("skips the check for in-app navigations, prefetches and actions", async () => {
    await proxy(
      new NextRequest("https://store.example/us/en/products/gone", {
        headers: { "sec-fetch-dest": "empty" },
      }),
    );
    await proxy(
      new NextRequest("https://store.example/us/en/products/gone", {
        method: "POST",
      }),
    );

    expect(checkStorefrontResource).not.toHaveBeenCalled();
  });

  it("answers the 404 page's actions and refreshes with the 404 page", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/gone", {
        method: "POST",
        headers: { cookie: "spree_missing_page=1", "next-action": "abc" },
      }),
    );

    expect(checkStorefrontResource).not.toHaveBeenCalled();
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("clears the marker once the record exists again", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt", {
        headers: { cookie: "spree_missing_page=1" },
      }),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.headers.get("set-cookie")).toContain(
      "spree_missing_page=;",
    );
  });

  it("keeps locale redirects ahead of the check", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/US/EN/products/gone"),
    );

    expect(response.headers.get("location")).toBe(
      "https://store.example/us/en/products/gone",
    );
    expect(checkStorefrontResource).not.toHaveBeenCalled();
  });

  it("leaves files at the site root, such as /llms.txt, to their own routes", () => {
    for (const url of ["/llms.txt", "/robots.txt", "/sitemap/0.xml"]) {
      expect(
        unstable_doesMiddlewareMatch({
          config,
          url: `https://store.example${url}`,
        }),
      ).toBe(false);
    }
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "https://store.example/us/en/products/t-shirt",
      }),
    ).toBe(true);
  });

  it("leaves Markdown pages and their handlers to the next.config rewrites", () => {
    for (const url of [
      "/us/en/products/t-shirt.md",
      "/us/en/c/men/t-shirts.md",
      "/api/markdown/us/en/products/t-shirt",
    ]) {
      expect(
        unstable_doesMiddlewareMatch({
          config,
          url: `https://store.example${url}`,
        }),
      ).toBe(false);
    }
  });
});
