// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  markets: vi.fn(),
  categories: vi.fn(),
  policies: vi.fn(),
  storeUrl: "https://shop.example" as string | undefined,
}));

vi.mock("next/server", () => ({ connection: vi.fn() }));
const request = vi.hoisted(() => ({ headers: null as Headers | null }));
vi.mock("next/headers", () => ({
  headers: async () => {
    if (!request.headers) throw new Error("outside a request scope");
    return request.headers;
  },
}));
vi.mock("@/lib/data/markets", () => ({ getStorefrontMarkets: api.markets }));
vi.mock("@/lib/data/categories", () => ({ getCategories: api.categories }));
vi.mock("@/lib/data/policies", () => ({ listPolicies: api.policies }));
vi.mock("@/lib/data/store", () => ({
  getStore: async () => ({ name: "Acme", meta_description: "Outdoor gear." }),
}));
vi.mock("@/lib/spree", () => ({ isMarketplaceEnabled: () => false }));
vi.mock("@/lib/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/store")>()),
  getDefaultCountry: () => "us",
  getDefaultLocale: () => "en",
  getStoreUrl: () => api.storeUrl,
}));
vi.mock("../sitemap", () => ({
  generateSitemaps: async () => [{ id: 0 }],
}));

import { GET } from "./route";

const market = {
  id: "mkt_eu",
  name: "Europe",
  currency: "EUR",
  default: true,
  default_locale: "de",
  supported_locales: ["de", "en"],
  countries: [{ iso: "DE" }],
};

const usMarket = {
  id: "mkt_us",
  name: "North America",
  currency: "USD",
  default: false,
  default_locale: "en",
  supported_locales: ["en", "es"],
  countries: [{ iso: "US" }, { iso: "CA" }],
};

describe("GET /llms.txt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.storeUrl = "https://shop.example";
    api.markets.mockResolvedValue({ data: [market] });
    api.categories.mockResolvedValue({
      data: [{ name: "Damen", permalink: "damen" }],
    });
    api.policies.mockResolvedValue([
      { name: "Rückgabe", slug: "returns-policy" },
    ]);
  });

  it("links the default market's pages", async () => {
    const response = await GET();
    const text = await response.text();

    expect(response.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(api.categories).toHaveBeenCalledWith(
      { depth_eq: 0, limit: 100, fields: ["name", "permalink"] },
      { country: "DE", locale: "de" },
    );
    expect(text).toContain("# Acme\n\n> Outdoor gear.");
    expect(text).toContain("- [Damen](https://shop.example/de/de/c/damen.md)");
    expect(text).toContain(
      "- [Rückgabe](https://shop.example/de/de/policies/returns-policy.md)",
    );
    expect(text).not.toContain("## Other markets");
    expect(text).toContain("- [Sitemap](https://shop.example/sitemap/0.xml)");
  });

  it("names the other markets and links each one's home page", async () => {
    api.markets.mockResolvedValue({
      data: [
        market,
        usMarket,
        // No countries: the storefront has no route for it.
        { ...usMarket, id: "mkt_empty", name: "Empty", countries: [] },
      ],
    });

    const text = await (await GET()).text();

    // The configured default, us/en, is served by North America, so the
    // file covers that market and lists the others.
    expect(text).toContain("- [Home](https://shop.example/us/en.md)");
    expect(text).toContain(
      "- [Europe](https://shop.example/de/de): Germany (de); German (de), English (en); prices in EUR",
    );
    expect(text).not.toContain("[North America]");
    expect(text).not.toContain("[Empty]");
  });

  it("still answers with a valid file when the Store API is down", async () => {
    api.markets.mockRejectedValue(new Error("down"));
    api.categories.mockRejectedValue(new Error("down"));
    api.policies.mockRejectedValue(new Error("down"));
    api.storeUrl = undefined;

    const response = await GET();
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).toMatch(/^# Acme\n/);
    expect(text).toContain("- [Home](/us/en.md)");
    expect(text).not.toContain("## Categories");
    expect(text).not.toContain("## Sitemaps");
  });

  it("lets CDNs cache the file as long as the data behind it", async () => {
    const response = await GET();

    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=300, s-maxage=600, stale-while-revalidate=3000",
    );
  });

  it("logs the request with the agent's family, not its User-Agent", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    request.headers = new Headers({
      "user-agent":
        "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
    });

    try {
      await GET();
    } finally {
      request.headers = null;
    }

    expect(info).toHaveBeenCalledExactlyOnceWith(
      '[agent-docs] {"path":"/llms.txt","status":200,"via":"llms-txt","agent":"perplexity","bot":"PerplexityBot","kind":"search"}',
    );
  });
});
