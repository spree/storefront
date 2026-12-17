import { describe, expect, it } from "vitest";
import {
  countryCodeOf,
  isLocaleCode,
  routeCountryOf,
  storeApiOptions,
  toCountryCode,
  toCurrencyCode,
  toRouteCountry,
} from "@/lib/codes";

describe("code helpers", () => {
  it("reads a country code in any case", () => {
    expect(toCountryCode("us")).toBe("US");
    expect(toCountryCode(" De ")).toBe("DE");
    expect(toRouteCountry("PL")).toBe("pl");
  });

  it("rejects values that are no country code", () => {
    expect(toCountryCode("zz")).toBeUndefined();
    expect(toCountryCode("T1")).toBeUndefined();
    expect(toCountryCode("usa")).toBeUndefined();
    expect(toCountryCode(undefined)).toBeUndefined();
    expect(toRouteCountry("")).toBeUndefined();
  });

  it("converts between the URL and Store API spellings", () => {
    expect(countryCodeOf("us")).toBe("US");
    expect(routeCountryOf("US")).toBe("us");
    expect(storeApiOptions({ country: "de", locale: "de" })).toEqual({
      country: "DE",
      locale: "de",
    });
  });

  it("orders the Store API options as getLocaleOptions does", () => {
    // "use cache" keys on the serialized arguments, key order included.
    expect(
      Object.keys(storeApiOptions({ country: "de", locale: "de" })),
    ).toEqual(["locale", "country"]);
  });

  it("reads a currency code in any case", () => {
    expect(toCurrencyCode("eur")).toBe("EUR");
    expect(toCurrencyCode("XYZ")).toBeUndefined();
    expect(toCurrencyCode(42)).toBeUndefined();
  });

  it("accepts only the locale codes the Store API lists", () => {
    expect(isLocaleCode("en")).toBe(true);
    expect(isLocaleCode("en-GB")).toBe(true);
    expect(isLocaleCode("en_GB")).toBe(false);
    expect(isLocaleCode("EN")).toBe(false);
    expect(isLocaleCode(undefined)).toBe(false);
  });
});
