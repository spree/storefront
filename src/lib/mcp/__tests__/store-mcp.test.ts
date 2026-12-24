import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("store MCP routes without the Store API settings", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SPREE_API_URL", "");
    vi.stubEnv("SPREE_PUBLISHABLE_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers /.well-known/ucp with 404", async () => {
    const { ucpProfileResponse } = await import("../store-mcp");
    expect((await ucpProfileResponse()).status).toBe(404);
  });

  it("answers a POST to /mcp with 404", async () => {
    const { storeMcpResponse } = await import("../store-mcp");
    const response = await storeMcpResponse(
      new Request("https://store.example/mcp", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(404);
  });

  it("answers any other method with 405 and Allow: POST", async () => {
    const { storeMcpResponse } = await import("../store-mcp");
    const response = await storeMcpResponse(
      new Request("https://store.example/mcp", { method: "GET" }),
    );
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });
});

describe("agentCheckoutPath", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("opens the link page under the default country and language", async () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_COUNTRY", "DE");
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_LOCALE", "de");
    const { agentCheckoutPath } = await import("../store-mcp");

    expect(agentCheckoutPath({ id: "cart_abc123", token: "a b/c" })).toBe(
      "/de/de/cart/resume?id=cart_abc123&token=a+b%2Fc",
    );
  });
});
