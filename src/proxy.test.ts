import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { isMissingStorefrontResource } = vi.hoisted(() => ({
  isMissingStorefrontResource: vi.fn(),
}));

vi.mock("@/lib/spree/missing-resource", () => ({
  isMissingStorefrontResource,
}));

vi.mock("@/lib/store", () => ({
  getDefaultCountry: () => "us",
  getDefaultLocale: () => "en",
}));

import {
  MARKDOWN_PATH_HEADER,
  MARKDOWN_VIA_HEADER,
} from "@/lib/markdown/negotiation";
import { config, proxy } from "@/proxy";

const REWRITE_HEADER = "x-middleware-rewrite";

/** A request header the proxy passes on to the route. */
function requestOverride(response: Response, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

describe("proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMissingStorefrontResource.mockResolvedValue(false);
  });

  it("answers a missing product with the 404 page", async () => {
    isMissingStorefrontResource.mockResolvedValue(true);

    const response = await proxy(
      new NextRequest("https://store.example/de/de/products/gone"),
    );

    expect(isMissingStorefrontResource).toHaveBeenCalledWith("/products/gone", {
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

  it("marks the missing URL so the 404 page's own requests reach it", async () => {
    isMissingStorefrontResource.mockResolvedValue(true);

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

    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
  });

  it("answers the 404 page's actions and refreshes with the 404 page", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/gone", {
        method: "POST",
        headers: { cookie: "spree_missing_page=1", "next-action": "abc" },
      }),
    );

    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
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
    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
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

  it("runs for Markdown pages but leaves their handlers alone", () => {
    for (const [url, matches] of [
      ["/us/en/products/t-shirt.md", true],
      ["/us/en/c/men/t-shirts.md", true],
      ["/api/markdown/us/en/products/t-shirt", false],
      ["/_next/static/chunks/notes.md", false],
    ] as const) {
      expect(
        unstable_doesMiddlewareMatch({
          config,
          url: `https://store.example${url}`,
        }),
      ).toBe(matches);
    }
  });

  it("records a .md request and leaves it to the next.config rewrite", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt.md", {
        headers: { [MARKDOWN_VIA_HEADER]: "accept" },
      }),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.headers.get("location")).toBeNull();
    expect(requestOverride(response, MARKDOWN_VIA_HEADER)).toBe("md-url");
    expect(requestOverride(response, MARKDOWN_PATH_HEADER)).toBe(
      "/us/en/products/t-shirt.md",
    );
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

describe("proxy Accept negotiation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMissingStorefrontResource.mockResolvedValue(false);
  });

  function get(path: string, headers: Record<string, string> = {}) {
    return proxy(new NextRequest(`https://store.example${path}`, { headers }));
  }

  it.each([
    [
      "/us/en/products/t-shirt",
      "https://store.example/api/markdown/us/en/products/t-shirt",
    ],
    [
      "/de/de/c/herren/t-shirts",
      "https://store.example/api/markdown/de/de/c/herren/t-shirts",
    ],
    [
      "/us/en/products?q=tee&page=2",
      "https://store.example/api/markdown/us/en/products?q=tee&page=2",
    ],
    [
      "/us/en/collections?page=2",
      "https://store.example/api/markdown/us/en/collections?page=2",
    ],
    [
      "/us/en/collections/summer",
      "https://store.example/api/markdown/us/en/collections/summer",
    ],
    [
      "/us/en/policies/returns-policy",
      "https://store.example/api/markdown/us/en/policies/returns-policy",
    ],
  ])("answers %s with its Markdown for an agent", async (path, target) => {
    const response = await get(path, {
      accept: "text/markdown, text/html;q=0.9, */*;q=0.8",
    });

    expect(response.headers.get(REWRITE_HEADER)).toBe(target);
    expect(response.headers.get("vary")).toBe("Accept");
    expect(requestOverride(response, MARKDOWN_VIA_HEADER)).toBe("accept");
    expect(requestOverride(response, MARKDOWN_PATH_HEADER)).toBe(
      path.split("?")[0],
    );
    // The Markdown handler checks the record itself.
    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
  });

  it("keeps HTML for a browser", async () => {
    const response = await get("/us/en/products/t-shirt", {
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    });

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(isMissingStorefrontResource).toHaveBeenCalled();
  });

  it("negotiates only pages with a Markdown version", async () => {
    for (const path of ["/us/en", "/us/en/cart", "/us/en/account"]) {
      const response = await get(path, { accept: "text/markdown" });
      expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    }
  });

  it("redirects a non-canonical URL before negotiating", async () => {
    const response = await get("/US/EN/products/t-shirt", {
      accept: "text/markdown",
    });

    expect(response.headers.get("location")).toBe(
      "https://store.example/us/en/products/t-shirt",
    );
  });

  it("leaves Server Actions to the page", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt", {
        method: "POST",
        headers: { accept: "text/markdown" },
      }),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
  });
});
