// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const API_URL = "https://api.internal.example";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  getConfig: () => ({ baseUrl: API_URL, publishableKey: "pk_storefront" }),
}));

/** Fresh routes, so no test sees another's cached key check or profile. */
async function routes() {
  vi.resetModules();
  return {
    mcp: await import("./route"),
    profile: await import("../.well-known/ucp/route"),
  };
}

const STORE = {
  id: "store_1",
  name: "Shop",
  storefront_url: "https://shop.example",
  server_side_key: true,
};

type Route = (url: URL, init: RequestInit) => Response;

const fetchMock = vi.fn<typeof fetch>();

/** Answers Store API calls by path, below /api/v3/store. */
function stubApi(routes: Record<string, Route | object>) {
  fetchMock.mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input));
    const path = url.pathname.replace("/api/v3/store", "");
    const route = routes[path];
    if (!route) {
      return Response.json(
        { error: { code: "record_not_found", message: "Not found" } },
        { status: 404 },
      );
    }
    return typeof route === "function"
      ? (route as Route)(url, init)
      : Response.json(route);
  });
}

function sentHeaders(path: string): Headers[] {
  return fetchMock.mock.calls
    .filter(([input]) => new URL(String(input)).pathname.endsWith(path))
    .map(([, init]) => new Headers(init?.headers));
}

function mcpRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://shop.example/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-Forwarded-For": "203.0.113.7",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const listMarkets = {
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name: "list_markets", arguments: {} },
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("/mcp", () => {
  it("runs the agent's tool call over the Store API with the storefront's key and the agent's address", async () => {
    stubApi({
      "/store": STORE,
      "/markets": { data: [{ id: "mkt_1", currency: "USD" }], meta: {} },
    });

    const { mcp } = await routes();
    const response = await mcp.POST(
      mcpRequest(listMarkets, {
        "X-Spree-Api-Key": "pk_agent",
        "X-Spree-Channel": "wholesale",
        Cookie: "_spree_cart_token=abc",
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result.structuredContent.records).toEqual([
      { id: "mkt_1", currency: "USD" },
    ]);
    for (const headers of sentHeaders("/markets")) {
      expect(headers.get("X-Spree-Api-Key")).toBe("pk_storefront");
      expect(headers.get("X-Spree-Buyer-IP")).toBe("203.0.113.7");
      expect(headers.has("X-Spree-Channel")).toBe(false);
      expect(headers.has("Cookie")).toBe(false);
    }
  });

  it("answers 502 when the storefront's key is not a server-side key", async () => {
    stubApi({ "/store": { ...STORE, server_side_key: false } });

    const { mcp } = await routes();
    const response = await mcp.POST(mcpRequest(listMarkets));

    expect(response.status).toBe(502);
  });

  it.each(["GET", "DELETE"] as const)("answers %s with 405", async (method) => {
    const { mcp } = await routes();
    const response = await mcp[method](
      new Request("https://shop.example/mcp", { method }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("/.well-known/ucp", () => {
  it("names the storefront's /mcp", async () => {
    stubApi({ "/store": STORE });

    const { profile: route } = await routes();
    const response = await route.GET();

    expect(response.status).toBe(200);
    const profile = await response.json();
    expect(profile.ucp.services["dev.ucp.shopping"][0].endpoint).toBe(
      "https://shop.example/mcp",
    );
  });

  it("passes a Store API 429 on with its Retry-After", async () => {
    stubApi({
      "/store": () =>
        Response.json(
          { error: { code: "rate_limit_exceeded", message: "Slow down" } },
          { status: 429, headers: { "Retry-After": "20" } },
        ),
    });

    const { profile: route } = await routes();
    const response = await route.GET();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("20");
  });
});
