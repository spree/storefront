import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { isMissingStorefrontResource, storeRequiresSignIn } = vi.hoisted(() => ({
  storeRequiresSignIn: vi.fn(async () => false),
  isMissingStorefrontResource: vi.fn(),
}));

vi.mock("@/lib/spree/missing-resource", () => ({
  isMissingStorefrontResource,
}));

vi.mock("@/lib/spree/storefront-access", () => ({ storeRequiresSignIn }));

const latestSellerPages = vi.hoisted(() => vi.fn());
vi.mock("@/lib/spree/seller-pages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/spree/seller-pages")>()),
  latestSellerPages,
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
      country: "DE",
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
    expect(cookie).toContain("spree_missing_page=guest%404");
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
        headers: { cookie: "spree_missing_page=guest@4", "next-action": "abc" },
      }),
    );

    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("doesn't take the marker of the page above for its own", async () => {
    // The browser sends the cookie of /us/en/sellers here too.
    const response = await proxy(
      new NextRequest("https://store.example/us/en/sellers/acme", {
        headers: {
          cookie: "spree_missing_page=guest@3",
          "sec-fetch-dest": "empty",
        },
      }),
    );

    expect(isMissingStorefrontResource).toHaveBeenCalledWith("/sellers/acme", {
      country: "US",
      locale: "en",
    });
    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
  });

  it("shows the seller directory once the store turned it on", async () => {
    // Opened while it was off, then followed from a link in the menu.
    const visit = () =>
      proxy(
        new NextRequest("https://store.example/us/en/sellers", {
          headers: {
            cookie: "spree_missing_page=guest@3",
            "sec-fetch-dest": "empty",
          },
        }),
      );

    isMissingStorefrontResource.mockResolvedValueOnce(true);
    expect((await visit()).headers.get(REWRITE_HEADER)).not.toBeNull();

    isMissingStorefrontResource.mockResolvedValueOnce(false);
    expect((await visit()).headers.get(REWRITE_HEADER)).toBeNull();
  });

  it("keeps a seller 404's own actions on the 404 page", async () => {
    // This server may not have the setting the 404 was answered with.
    const response = await proxy(
      new NextRequest("https://store.example/us/en/sellers", {
        method: "POST",
        headers: { cookie: "spree_missing_page=guest@3", "next-action": "abc" },
      }),
    );

    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("finds its own marker beside that of a missing page above it", async () => {
    // Browsers send the cookie with the longest path first.
    const response = await proxy(
      new NextRequest("https://store.example/us/en/c/gone/child", {
        method: "POST",
        headers: {
          cookie: "spree_missing_page=guest%405; spree_missing_page=guest%404",
          "next-action": "abc",
        },
      }),
    );

    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("sets no cookie for the marker of a missing page above", async () => {
    // Next.js renders the page again after an action the proxy set a cookie on.
    const response = await proxy(
      new NextRequest("https://store.example/us/en/sellers/acme", {
        method: "POST",
        headers: {
          cookie:
            "spree_missing_page=guest@3; spree_country=us; spree_locale=en",
          "next-action": "abc",
        },
      }),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each([
    ["GET", "/us/en/sellers/acme", false, true],
    ["GET", "/us/en/sellers/acme", true, false],
    ["GET", "/us/en/sellers/acme", null, false],
    // The page on screen keeps its actions.
    ["POST", "/us/en/sellers/acme", false, false],
    ["GET", "/us/en/products/t-shirt", false, false],
  ])(
    "answers an open tab's %s of %s, with seller pages %s",
    async (method, path, shown, notFound) => {
      latestSellerPages.mockResolvedValueOnce(shown);
      const response = await proxy(
        new NextRequest(`https://store.example${path}`, {
          method,
          headers: { "sec-fetch-dest": "empty" },
        }),
      );
      latestSellerPages.mockReset();

      expect(response.headers.get(REWRITE_HEADER) !== null).toBe(notFound);
      expect(isMissingStorefrontResource).not.toHaveBeenCalled();
    },
  );

  it("clears the marker once the record exists again", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt", {
        headers: { cookie: "spree_missing_page=guest@4" },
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

  it("runs for every .md URL and the Markdown handlers", () => {
    for (const [url, matches] of [
      ["/us/en/products/t-shirt.md", true],
      ["/us/en/c/men/t-shirts.md", true],
      ["/api/markdown/us/en/products/t-shirt", true],
      ["/api/markdown/us/en/c/men/t-shirts", true],
      // MARKDOWN_REWRITES sends these to a Markdown handler as well.
      ["/api/en/products/t-shirt.md", true],
      ["/_next/en/products/t-shirt.md", true],
      // The router matches the extension in any case.
      ["/us/en/products/t-shirt.MD", true],
      ["/us/en/c/men.Md", true],
      ["/api/webhooks/spree", false],
      ["/_next/static/chunks/main.js", false],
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

  it("checks a product as the signed-in customer so their catalog products open", async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `h.${btoa(JSON.stringify({ exp }))}.s`;

    await proxy(
      new NextRequest("https://store.example/us/en/products/catalog-only", {
        headers: { cookie: `_spree_jwt=${token}` },
      }),
    );

    expect(isMissingStorefrontResource).toHaveBeenCalledWith(
      "/products/catalog-only",
      { country: "US", locale: "en", token },
    );
  });

  it("checks a product for the company the customer chose, and marks a 404 for it alone", async () => {
    isMissingStorefrontResource.mockResolvedValue(true);
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `h.${btoa(JSON.stringify({ exp, user_id: "42" }))}.s`;
    const visit = (company: string, marker = "") =>
      proxy(
        new NextRequest("https://store.example/us/en/products/catalog-only", {
          headers: {
            cookie: `${marker}_spree_buying_company=${company}; _spree_jwt=${token}`,
            "sec-fetch-dest": marker ? "empty" : "document",
          },
        }),
      );

    const response = await visit("comp_1");
    expect(isMissingStorefrontResource).toHaveBeenCalledWith(
      "/products/catalog-only",
      { country: "US", locale: "en", token, company: "comp_1" },
    );
    const marker = response.cookies.get("spree_missing_page")?.value;
    expect(marker).toBe("customer:42:comp_1@4");

    await visit("comp_1", `spree_missing_page=${marker}; `);
    expect(isMissingStorefrontResource).toHaveBeenCalledTimes(1);
    await visit("comp_2", `spree_missing_page=${marker}; `);
    expect(isMissingStorefrontResource).toHaveBeenCalledTimes(2);
    // A refused company is not sent.
    await visit("!comp_1");
    expect(isMissingStorefrontResource).toHaveBeenLastCalledWith(
      "/products/catalog-only",
      { country: "US", locale: "en", token },
    );
  });

  it("checks as a guest when the customer's token has expired", async () => {
    const exp = Math.floor(Date.now() / 1000) - 60;
    const token = `h.${btoa(JSON.stringify({ exp }))}.s`;

    await proxy(
      new NextRequest("https://store.example/us/en/products/t-shirt", {
        headers: { cookie: `_spree_jwt=${token}` },
      }),
    );

    expect(isMissingStorefrontResource).toHaveBeenCalledWith(
      "/products/t-shirt",
      { country: "US", locale: "en" },
    );
  });

  it("keeps a guest's 404 marker from hiding a product from a signed-in customer", async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `h.${btoa(JSON.stringify({ exp, user_id: "42" }))}.s`;

    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/catalog-only", {
        headers: {
          cookie: `spree_missing_page=guest@4; _spree_jwt=${token}`,
          "sec-fetch-dest": "empty",
        },
      }),
    );

    // Checked again as the customer, and the stale marker is cleared.
    expect(isMissingStorefrontResource).toHaveBeenCalledWith(
      "/products/catalog-only",
      { country: "US", locale: "en", token },
    );
    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.headers.get("set-cookie")).toContain(
      "spree_missing_page=;",
    );
  });

  it("keeps the 404 page when a refreshed session finds the record still missing", async () => {
    isMissingStorefrontResource.mockResolvedValue(true);
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `h.${btoa(JSON.stringify({ exp }))}.s`;

    // An expired token refreshed on the 404 page: the marker was set as a
    // guest, and this token has no user_id, so it is checked again either way.
    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/gone", {
        headers: {
          cookie: `spree_missing_page=guest@4; _spree_jwt=${token}`,
          "sec-fetch-dest": "empty",
        },
      }),
    );

    expect(isMissingStorefrontResource).toHaveBeenCalledTimes(1);
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
  });

  it("marks a customer's 404 for that customer only", async () => {
    isMissingStorefrontResource.mockResolvedValue(true);
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `h.${btoa(JSON.stringify({ exp, user_id: "42" }))}.s`;

    const response = await proxy(
      new NextRequest("https://store.example/us/en/products/elsewhere", {
        headers: { cookie: `_spree_jwt=${token}` },
      }),
    );
    expect(response.cookies.get("spree_missing_page")?.value).toBe(
      "customer:42@4",
    );

    // That customer's own follow-up requests reach the 404 page.
    const followUp = await proxy(
      new NextRequest("https://store.example/us/en/products/elsewhere", {
        headers: {
          cookie: `spree_missing_page=customer:42@4; _spree_jwt=${token}`,
          "sec-fetch-dest": "empty",
        },
      }),
    );
    expect(followUp.headers.get(REWRITE_HEADER)).toBe(
      "https://store.example/_storefront-not-found",
    );
    // Trusted without a second lookup.
    expect(isMissingStorefrontResource).toHaveBeenCalledTimes(1);
  });
});

describe("proxy for direct Markdown handler requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMissingStorefrontResource.mockResolvedValue(false);
  });

  it.each(["/api/en/products/t-shirt.md", "/us/en/products/t-shirt.MD"])(
    "records %s as a .md request",
    async (path) => {
      const response = await proxy(
        new NextRequest(`https://store.example${path}`, {
          headers: {
            [MARKDOWN_VIA_HEADER]: "accept",
            [MARKDOWN_PATH_HEADER]: "/forged",
          },
        }),
      );

      expect(requestOverride(response, MARKDOWN_VIA_HEADER)).toBe("md-url");
      expect(requestOverride(response, MARKDOWN_PATH_HEADER)).toBe(path);
    },
  );

  it("drops a record of the request's origin that the client sent", async () => {
    const response = await proxy(
      new NextRequest("https://store.example/api/markdown/us/en/products/tee", {
        headers: {
          [MARKDOWN_VIA_HEADER]: "accept",
          [MARKDOWN_PATH_HEADER]: "/forged",
          "user-agent": "curl/8.4.0",
        },
      }),
    );

    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
    expect(response.headers.get("location")).toBeNull();
    const passedOn = response.headers.get("x-middleware-override-headers");
    expect(passedOn).not.toContain(MARKDOWN_VIA_HEADER);
    expect(passedOn).not.toContain(MARKDOWN_PATH_HEADER);
    expect(passedOn).toContain("user-agent");
    expect(isMissingStorefrontResource).not.toHaveBeenCalled();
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

describe("proxy in a store that requires sign-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isMissingStorefrontResource.mockResolvedValue(false);
    storeRequiresSignIn.mockResolvedValue(true);
  });
  afterEach(() => {
    storeRequiresSignIn.mockResolvedValue(false);
  });

  function jwt(expiresIn: number): string {
    const claims = {
      user_id: 7,
      exp: Math.floor(Date.now() / 1000) + expiresIn,
    };
    return `h.${btoa(JSON.stringify(claims))}.s`;
  }

  function visit(
    path: string,
    init: { cookie?: string; method?: string } = {},
  ) {
    return proxy(
      new NextRequest(`https://store.example${path}`, {
        method: init.method,
        headers: init.cookie ? { cookie: init.cookie } : undefined,
      }),
    );
  }

  it.each([
    ["/us/en", "/us/en"],
    ["/us/en/products/tee?variant=v1", "/us/en/products/tee?variant=v1"],
    ["/us/en/c/men/shirts", "/us/en/c/men/shirts"],
    ["/us/en/cart", "/us/en/cart"],
    ["/de/de/policies", "/de/de/policies"],
    ["/us/en/policies/terms/more", "/us/en/policies/terms/more"],
  ])("sends a guest from %s to sign in and back", async (path, returnTo) => {
    const response = await visit(path);

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe(
      `/${path.split("/").slice(1, 3).join("/")}/account`,
    );
    expect(location.searchParams.get("redirect")).toBe(returnTo);
    // The market of the page they wanted is remembered.
    expect(response.cookies.get("spree_country")?.value).toBe(
      path.split("/")[1],
    );
  });

  it.each([
    "/us/en/account",
    "/us/en/account?redirect=%2Fus%2Fen",
    "/us/en/account/register",
    "/us/en/account/register/business",
    "/us/en/account/forgot-password",
    "/us/en/account/reset-password",
    "/us/en/account/confirm-email",
    "/us/en/account/company-invitation",
    "/us/en/policies/terms-of-service",
    "/de/de/policies/agb/",
  ])("lets a guest open %s", async (path) => {
    const response = await visit(path);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("lets a signed-in customer in, and checks each record as them", async () => {
    const token = jwt(3600);
    const response = await visit("/us/en/c/men", {
      cookie: `_spree_jwt=${token}`,
    });

    expect(response.status).toBe(200);
    expect(isMissingStorefrontResource).toHaveBeenCalledWith("/c/men", {
      country: "US",
      locale: "en",
      token,
      signInRequired: true,
    });
  });

  it("sends an expired session to the page that renews it", async () => {
    const response = await visit("/us/en/products", {
      cookie: `_spree_jwt=${jwt(-60)}; _spree_refresh_token=r`,
    });

    expect(response.headers.get("location")).toBe(
      "https://store.example/us/en/account?redirect=%2Fus%2Fen%2Fproducts",
    );
  });

  it("leaves Server Actions alone, such as the one that renews a session", async () => {
    const response = await visit("/us/en/products", { method: "POST" });

    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["/us/en/products.md", "/api/markdown/us/en/products"])(
    "refuses the Markdown of %s",
    async (path) => {
      expect((await visit(path)).status).toBe(401);
    },
  );
});
