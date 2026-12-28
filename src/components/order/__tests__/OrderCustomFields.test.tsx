import type { CustomField } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));

import { OrderCustomFields } from "@/components/order/OrderCustomFields";

function field(field_type: CustomField["field_type"], display_value: string) {
  return {
    id: "cf_1",
    key: `checkout.${field_type}`,
    label: `A ${field_type}`,
    field_type,
    value: display_value,
    display_value,
  } satisfies CustomField;
}

describe("OrderCustomFields", () => {
  it("shows each value under its label, and a date as the day it names", () => {
    render(
      <OrderCustomFields
        fields={[
          field("choice", "Gift box"),
          field("date", "2026-12-24"),
          field("date_time", new Date("2026-12-24T18:30").toISOString()),
        ]}
      />,
    );

    expect(screen.getByText("A choice").nextSibling).toHaveTextContent(
      "Gift box",
    );
    expect(screen.getByText("A date").nextSibling).toHaveTextContent(
      "Dec 24, 2026",
    );
    // The zone the shopper picked it in, which is this one.
    expect(screen.getByText("A date_time").nextSibling).toHaveTextContent(
      /December 24, 2026.*06:30 PM/,
    );
  });

  it("leaves a time out of the server's page, which cannot know the shopper's zone", () => {
    const html = renderToString(
      <OrderCustomFields
        fields={[field("date_time", "2026-12-24T18:30:00Z")]}
      />,
    );
    expect(html).toContain("A date_time");
    expect(html).not.toContain("2026");
  });
});
