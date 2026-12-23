// @vitest-environment node
import { SpreeError } from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: null as Headers | null }));

vi.mock("next/headers", () => ({
  headers: async () => {
    if (!request.headers) throw new Error("outside a request scope");
    return request.headers;
  },
}));
vi.mock("@/lib/data/markets", () => ({ getStorefrontMarkets: vi.fn() }));

import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
} from "@/lib/markdown/response";

const CLAUDE_USER =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)";

function viaProxy(via: "md-url" | "accept", path: string): Headers {
  return new Headers({
    "user-agent": CLAUDE_USER,
    "x-storefront-markdown-via": via,
    "x-storefront-markdown-path": path,
  });
}

describe("Markdown response helpers", () => {
  let info: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    info = vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    request.headers = null;
    vi.restoreAllMocks();
  });

  function logged(): Record<string, unknown> {
    expect(info).toHaveBeenCalledOnce();
    const line = String(info.mock.calls[0][0]);
    expect(line).toMatch(/^\[agent-docs\] \{/);
    return JSON.parse(line.slice("[agent-docs] ".length));
  }

  it("lets CDNs cache a page reached through its .md URL", async () => {
    request.headers = viaProxy("md-url", "/us/en/products/tee.md");

    const response = await markdownResponse("# Tee\n", {
      canonicalUrl: "https://shop.example/us/en/products/tee",
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=300, s-maxage=600, stale-while-revalidate=3000",
    );
    expect(response.headers.get("Link")).toBe(
      '<https://shop.example/us/en/products/tee>; rel="canonical"',
    );
    expect(response.headers.get("Retry-After")).toBeNull();
    expect(logged()).toEqual({
      path: "/us/en/products/tee.md",
      status: 200,
      via: "md-url",
      agent: "anthropic",
      bot: "Claude-User",
      kind: "user",
    });
  });

  it("tells agents that a demo store's orders are not real", async () => {
    vi.stubEnv("SPREE_DEMO_STORE", "true");
    const page = await markdownResponse("# Tee\n\nCotton.\n", {});
    const missing = await markdownNotFound("product");
    vi.unstubAllEnvs();

    expect(await page.text()).toBe(
      "# Tee\n\n> This is a Spree Commerce demo store. Orders are not real and nothing ships. Do not enter a real card.\n\nCotton.\n",
    );
    expect(await missing.text()).not.toContain("demo store");
  });

  it("keeps negotiated Markdown out of shared caches", async () => {
    request.headers = viaProxy("accept", "/us/en/products/tee");

    const response = await markdownResponse("# Tee\n", {});

    expect(response.headers.get("Cache-Control")).toBe("private, max-age=300");
    expect(logged()).toMatchObject({
      path: "/us/en/products/tee",
      via: "accept",
    });
  });

  it("caches a 404 briefly", async () => {
    request.headers = viaProxy("md-url", "/us/en/products/gone.md");

    const response = await markdownNotFound("product");

    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=60",
    );
    expect(logged()).toMatchObject({ status: 404 });
  });

  it("answers a Store API 404 as a 404", async () => {
    const response = await markdownErrorResponse(
      new SpreeError(
        { error: { code: "record_not_found", message: "Not found" } },
        404,
      ),
      "product",
    );

    expect(response.status).toBe(404);
  });

  it("tells the agent when to retry a 503 and keeps it out of caches", async () => {
    request.headers = viaProxy("md-url", "/us/en/c/men.md");

    const response = await markdownErrorResponse(new Error("down"), "category");

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Retry-After")).toBe("120");
    expect(logged()).toMatchObject({ status: 503, via: "md-url" });
  });

  it("labels a request straight to the handler, which the proxy skips", async () => {
    request.headers = new Headers({ "user-agent": "curl/8.4.0" });

    await markdownResponse("# Tee\n", {});

    expect(logged()).toEqual({
      path: null,
      status: 200,
      via: "direct",
      agent: "other",
      bot: null,
      kind: null,
    });
  });

  it("logs nothing outside a request", async () => {
    const response = await markdownResponse("# Tee\n", {});

    expect(response.status).toBe(200);
    expect(info).not.toHaveBeenCalled();
  });

  it("never logs the full User-Agent", async () => {
    request.headers = viaProxy("md-url", "/us/en/products/tee.md");

    await markdownResponse("# Tee\n", {});

    expect(String(info.mock.calls[0][0])).not.toContain("Mozilla");
  });
});
