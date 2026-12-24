import { describe, expect, it, vi } from "vitest";
import {
  CREDENTIAL_KEY_SNIPPETS,
  PII_DATA_COLLECTION,
  PRIVATE_DATA_COLLECTION,
} from "@/lib/sentry-data-collection";
import { redactRequest } from "@/lib/sentry-request-error";

vi.mock("@sentry/nextjs", () => ({ captureRequestError: vi.fn() }));

describe("redactRequest", () => {
  it("takes a checkout link's cart token out of the path and headers", () => {
    const redacted = redactRequest({
      path: "/us/en/cart/resume?id=cart_abc123&token=secret",
      method: "GET",
      headers: {
        "x-spree-request-search": "?id=cart_abc123&token=secret",
        "x-spree-token": "secret",
        referer: "https://shop.test/account/reset-password?token=secret",
        accept: "text/html",
      },
    });

    expect(redacted.path).toBe(
      "/us/en/cart/resume?id=cart_abc123&token=%5BFiltered%5D",
    );
    expect(redacted.headers).toEqual({
      "x-spree-request-search": "[Filtered]",
      "x-spree-token": "[Filtered]",
      referer: "[Filtered]",
      accept: "text/html",
    });
    expect(JSON.stringify(redacted)).not.toContain("secret");
  });

  it("leaves a path with no query alone", () => {
    expect(
      redactRequest({ path: "/us/en/cart", method: "GET", headers: {} }).path,
    ).toBe("/us/en/cart");
  });
});

describe("PRIVATE_DATA_COLLECTION", () => {
  it("keeps cart tokens out of spans' query params and request headers", () => {
    for (const snippet of CREDENTIAL_KEY_SNIPPETS) {
      expect(PRIVATE_DATA_COLLECTION.urlQueryParams.deny).toContain(snippet);
      expect(PRIVATE_DATA_COLLECTION.httpHeaders.request.deny).toContain(
        snippet,
      );
    }
  });
});

describe("request headers", () => {
  it.each([
    ["by default", PRIVATE_DATA_COLLECTION],
    ["with personal data on", PII_DATA_COLLECTION],
  ])("keep out the address of the page before, %s", (_name, collection) => {
    expect(collection.httpHeaders.request.deny).toContain("referer");
  });
});

describe("response headers", () => {
  it.each([
    ["by default", PRIVATE_DATA_COLLECTION],
    ["with personal data on", PII_DATA_COLLECTION],
  ])(
    "keep out the query a middleware answer repeats, %s",
    (_name, collection) => {
      const denied = (header: string) =>
        collection.httpHeaders.response.deny.some((snippet) =>
          header.includes(snippet),
        );

      expect(denied("x-middleware-request-x-spree-request-search")).toBe(true);
      expect(denied("location")).toBe(true);
      expect(denied("content-type")).toBe(false);
    },
  );
});

describe("PII_DATA_COLLECTION", () => {
  it("keeps cart tokens out when personal data collection is on", () => {
    for (const snippet of CREDENTIAL_KEY_SNIPPETS) {
      expect(PII_DATA_COLLECTION.urlQueryParams.deny).toContain(snippet);
      expect(PII_DATA_COLLECTION.httpHeaders.request.deny).toContain(snippet);
      expect(PII_DATA_COLLECTION.cookies.deny).toContain(snippet);
    }
  });

  it("collects no request bodies or local variables, which cannot be filtered", () => {
    expect(PII_DATA_COLLECTION.httpBodies).toEqual([]);
    expect(PII_DATA_COLLECTION.stackFrameVariables).toBe(false);
  });
});
