import * as Sentry from "@sentry/nextjs";
import { SpreeError } from "@spree/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isRateLimited, onRequestError } from "@/lib/sentry-request-error";

vi.mock("@sentry/nextjs", () => ({ captureRequestError: vi.fn() }));

const request = {
  path: "/us/en/c/kitchen/juicers",
  method: "POST",
  headers: {},
};
const context = {
  routerKind: "App Router",
  routePath: "/[country]/[locale]/c/[...permalink]",
  routeType: "render",
} as const;

function spreeError(status: number, code: string) {
  return new SpreeError({ error: { code, message: "Failed" } }, status);
}

describe("isRateLimited", () => {
  it("is true for a Store API 429", () => {
    expect(isRateLimited(spreeError(429, "rate_limit_exceeded"))).toBe(true);
  });

  it("is true when only the code survived", () => {
    expect(isRateLimited({ code: "rate_limit_exceeded" })).toBe(true);
  });

  it("is false for other errors", () => {
    expect(isRateLimited(spreeError(500, "internal_error"))).toBe(false);
    expect(isRateLimited(new Error("boom"))).toBe(false);
    expect(isRateLimited(null)).toBe(false);
  });
});

describe("onRequestError", () => {
  afterEach(() => vi.mocked(Sentry.captureRequestError).mockClear());

  it("does not report a rate-limited request", () => {
    onRequestError(spreeError(429, "rate_limit_exceeded"), request, context);

    expect(Sentry.captureRequestError).not.toHaveBeenCalled();
  });

  it("reports every other error", () => {
    const error = spreeError(500, "internal_error");
    onRequestError(error, request, context);

    expect(Sentry.captureRequestError).toHaveBeenCalledWith(
      error,
      request,
      context,
    );
  });
});
