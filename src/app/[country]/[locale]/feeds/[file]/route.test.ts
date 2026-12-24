// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

vi.mock("@/lib/spree", () => ({
  getConfig: () => ({
    baseUrl: "https://api.internal.example/",
    publishableKey: "pk_storefront",
  }),
}));

const realFetch = globalThis.fetch;
const fetchMock = vi.fn<typeof fetch>();
const consoleError = vi.fn();

function get(
  file = "google.xml",
  {
    country = "us",
    locale = "en",
    ...init
  }: RequestInit & {
    country?: string;
    locale?: string;
  } = {},
): Promise<Response> {
  return GET(
    new Request(`https://shop.example/${country}/${locale}/feeds/file`, init),
    { params: Promise.resolve({ country, locale, file }) },
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(consoleError);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  consoleError.mockReset();
});

describe("product feed route", () => {
  it("passes the file on, with what a cache needs to revalidate it", async () => {
    fetchMock.mockResolvedValue(
      new Response("<rss/>", {
        headers: {
          "content-type": "application/xml",
          etag: '"abc"',
          "last-modified": "Wed, 23 Dec 2026 10:00:00 GMT",
          "cache-control": "private",
          "set-cookie": "session=1",
        },
      }),
    );

    const response = await get("google.xml", {
      country: "de",
      locale: "pt-BR",
      headers: { "x-forwarded-for": "203.0.113.7", cookie: "_spree_jwt=x" },
    });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<rss/>");
    expect(Object.fromEntries(response.headers)).toEqual({
      "cache-control": "public, max-age=0, s-maxage=600, must-revalidate",
      "content-security-policy": "sandbox",
      "content-type": "application/xml",
      etag: '"abc"',
      "last-modified": "Wed, 23 Dec 2026 10:00:00 GMT",
      "x-content-type-options": "nosniff",
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "https://api.internal.example/api/v3/store/data_feeds/google?country=de&locale=pt-BR",
    );
    expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
      "x-spree-api-key": "pk_storefront",
      "x-spree-buyer-ip": "203.0.113.7",
    });
  });

  it("serves ChatGPT's feed, which is JSON Lines", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"item_id":"variant_1"}\n', {
        headers: { "content-type": "application/jsonl" },
      }),
    );

    const response = await get("openai.jsonl");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/jsonl");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://api.internal.example/api/v3/store/data_feeds/openai?country=us&locale=en",
    );
  });

  it("answers 304 when the file has not changed", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 304, headers: { etag: '"abc"' } }),
    );

    const response = await get(undefined, {
      headers: {
        "if-none-match": '"abc"',
        "if-modified-since": "Wed, 23 Dec 2026 10:00:00 GMT",
      },
    });

    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe('"abc"');
    const sent = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(sent.get("if-none-match")).toBe('"abc"');
    expect(sent.get("if-modified-since")).toBe("Wed, 23 Dec 2026 10:00:00 GMT");
  });

  it.each([
    "google",
    ".xml",
    "openai.json",
    "...xml",
    "../products.xml",
    "a%2Fb.xml",
    "a?b.xml",
  ])("answers 404 for %s without asking the Store API", async (file) => {
    expect((await get(file)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 404 for a feed the Store API does not have", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 404 }));

    const response = await get();

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toContain("max-age=60");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("still answers when the connection breaks after the Store API's status", async () => {
    const body = new ReadableStream({
      start: (controller) => controller.error(new TypeError("terminated")),
    });
    fetchMock.mockResolvedValue(new Response(body, { status: 404 }));

    expect((await get()).status).toBe(404);
  });

  it("sends a rate limit back with its Retry-After", async () => {
    fetchMock.mockResolvedValue(
      new Response("{}", { status: 429, headers: { "retry-after": "30" } }),
    );

    const response = await get();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
  });

  it.each([
    [401, "shows prices to guests"],
    [403, "server-side key"],
    [500, "answered 500"],
  ])("answers 502 for a %i and logs why", async (status, reason) => {
    fetchMock.mockResolvedValue(new Response("secret", { status }));

    const response = await get();

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining(reason));
  });

  it("does not follow a redirect, which could take the key to another site", async () => {
    const asked: string[] = [];
    const server = createServer((request, response) => {
      asked.push(request.url ?? "");
      response.writeHead(302, { location: "/elsewhere" }).end();
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as AddressInfo;
    fetchMock.mockImplementation((url, init) => {
      const { pathname, search } = new URL(String(url));
      return realFetch(`http://127.0.0.1:${port}${pathname}${search}`, init);
    });

    try {
      const response = await get();

      expect(response.status).toBe(502);
      expect(asked).toEqual([
        "/api/v3/store/data_feeds/google?country=us&locale=en",
      ]);
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining("redirected"),
        expect.any(Error),
      );
    } finally {
      server.close();
    }
  });

  it("answers 502 when the Store API does not answer in time", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );

    const pending = get();
    await vi.advanceTimersByTimeAsync(30_000);

    expect((await pending).status).toBe(502);
  });

  it("does not log an outage when the client closes the connection", async () => {
    const client = new AbortController();
    fetchMock.mockImplementation(async (_url, init) => {
      client.abort();
      throw init?.signal?.reason;
    });

    await get(undefined, { signal: client.signal });

    expect(consoleError).not.toHaveBeenCalled();
  });

  it("does not cut off a download that outlasts the time limit", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(new Response("<rss/>"));

    const response = await get();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    expect(await response.text()).toBe("<rss/>");
  });
});
