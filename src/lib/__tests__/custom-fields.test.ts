import type { CustomField } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { customFieldText } from "@/lib/custom-fields";

function field(
  key: string,
  value: unknown,
  field_type: CustomField["field_type"] = "short_text",
): Pick<CustomField, "key" | "field_type" | "value"> {
  return { key, value, field_type };
}

describe("customFieldText", () => {
  it("reads the named field in any namespace, trimmed", () => {
    expect(
      customFieldText(
        [field("details.hero_headline", "  Sunlight  ")],
        "hero_headline",
      ),
    ).toBe("Sunlight");
  });

  it("prefers the custom namespace", () => {
    expect(
      customFieldText(
        [field("details.brand", "Other"), field("custom.brand", "Acme")],
        "brand",
      ),
    ).toBe("Acme");
  });

  it("ignores blank, non-text and missing fields", () => {
    expect(customFieldText([field("custom.brand", "   ")], "brand")).toBeNull();
    expect(
      customFieldText(
        [field("custom.brand", "<b>x</b>", "rich_text")],
        "brand",
      ),
    ).toBeNull();
    expect(customFieldText(undefined, "brand")).toBeNull();
  });
});
