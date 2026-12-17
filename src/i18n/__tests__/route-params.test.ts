import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not-found");
  },
}));

import { routeParams } from "@/i18n/route-params";

describe("routeParams", () => {
  it("narrows the country and locale segments and keeps the others", () => {
    expect(routeParams({ country: "us", locale: "de", slug: "tee" })).toEqual({
      country: "us",
      locale: "de",
      slug: "tee",
    });
  });

  it("narrows a locale-only segment set", () => {
    expect(routeParams({ locale: "en" })).toEqual({ locale: "en" });
  });

  it("answers a segment that is no code with a 404", () => {
    expect(() => routeParams({ country: "zz", locale: "en" })).toThrow(
      "not-found",
    );
    expect(() => routeParams({ country: "us", locale: "xx" })).toThrow(
      "not-found",
    );
  });
});
