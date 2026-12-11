// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  markets: vi.fn(),
  categories: vi.fn(),
  policies: vi.fn(),
  storeUrl: "https://shop.example" as string | undefined,
}));

vi.mock("next/server", () => ({ connection: vi.fn() }));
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
  default: true,
  default_locale: "de",
  supported_locales: ["de", "en"],
  countries: [{ iso: "DE" }],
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
      "- [Rückgabe](https://shop.example/de/de/policies/returns-policy)",
    );
    expect(text).toContain("- [Sitemap](https://shop.example/sitemap/0.xml)");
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
    expect(text).toContain("- [Home](/us/en)");
    expect(text).not.toContain("## Categories");
    expect(text).not.toContain("## Sitemaps");
  });
});
