import { describe, expect, it } from "vitest";
import {
  markdownCacheControl,
  markdownNotFoundBody,
  markdownResponseHeaders,
} from "../response";

describe("markdownCacheControl", () => {
  it.each([
    [
      200,
      false,
      "public, max-age=300, s-maxage=600, stale-while-revalidate=3000",
    ],
    [200, true, "private, max-age=300"],
    [404, false, "public, max-age=60, s-maxage=60"],
    [404, true, "private, max-age=60"],
    [503, false, "no-store"],
    [500, true, "no-store"],
  ])("caches a %i (negotiated: %s) as %s", (status, negotiated, expected) => {
    expect(markdownCacheControl(status, negotiated)).toBe(expected);
  });
});

describe("markdownResponseHeaders", () => {
  it("names the HTML page as canonical", () => {
    const headers = markdownResponseHeaders({
      status: 200,
      canonicalUrl: "https://shop.example/us/en/products/café",
      negotiated: false,
    });

    expect(headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(headers.get("Link")).toBe(
      '<https://shop.example/us/en/products/caf%C3%A9>; rel="canonical"',
    );
    expect(headers.has("Retry-After")).toBe(false);
  });

  it("asks an agent to retry a 503 later", () => {
    const headers = markdownResponseHeaders({ status: 503, negotiated: false });

    expect(headers.get("Retry-After")).toBe("120");
    expect(headers.has("Link")).toBe(false);
  });
});

describe("markdownNotFoundBody", () => {
  it("names what is missing", () => {
    expect(markdownNotFoundBody("product")).toBe(
      "# Not found\n\nThere is no product at this address.\n",
    );
  });
});
