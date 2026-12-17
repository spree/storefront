import { describe, expect, it } from "vitest";
import { isPlausibleTaxId, normalizeTaxId } from "../vat";

describe("normalizeTaxId", () => {
  it("drops spaces, dots and dashes and capitalises", () => {
    expect(normalizeTaxId(" de 123.456-789 ")).toBe("DE123456789");
  });
});

describe("isPlausibleTaxId", () => {
  it.each([
    "DE123456789",
    "de 123 456 789",
    "PL5252344078",
    "FR12345678901",
    "NL123456789B01",
    "ATU12345678",
    "EL123456789",
    "IE1234567WA",
    "XI123456789",
  ])("accepts the EU VAT number %s", (value) => {
    expect(isPlausibleTaxId(value)).toBe(true);
  });

  it.each([
    "DE12345678",
    "PL525234407",
    "NL123456789",
    "AT12345678",
    "FRI1234567890",
  ])("rejects %s, which breaks its country's format", (value) => {
    expect(isPlausibleTaxId(value)).toBe(false);
  });

  // The field takes any VAT or tax number, not only an EU one.
  it.each(["", "5252344078", "GB123456789", "12-3456789"])(
    "leaves %s to the merchant",
    (value) => {
      expect(isPlausibleTaxId(value)).toBe(true);
    },
  );
});
