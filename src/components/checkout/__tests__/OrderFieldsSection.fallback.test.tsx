import type { CustomFieldDefinition } from "@spree/sdk";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/components/custom-fields/CustomDateField", () => {
  throw new Error("Failed to load chunk");
});

import {
  OrderFieldsSection,
  type OrderFieldsSectionHandle,
} from "@/components/checkout/OrderFieldsSection";

it("asks for a date in the browser's own input when the calendar cannot be downloaded", async () => {
  const definition = {
    id: "cfdef_date",
    full_key: "checkout.delivery_date",
    label: "Delivery date",
    field_type: "date",
    validations: { required: true, min: "2026-12-10", max: null, choices: [] },
  } as unknown as CustomFieldDefinition;
  const onSave = vi.fn().mockResolvedValue({ success: true });
  const ref = createRef<OrderFieldsSectionHandle>();
  render(
    <OrderFieldsSection
      ref={ref}
      country="us"
      definitions={[definition]}
      initialValues={{}}
      onSave={onSave}
    />,
  );

  const input = await screen.findByLabelText("Delivery date");
  expect(input).toHaveAttribute("type", "date");
  expect(input).toHaveAttribute("min", "2026-12-10");
  fireEvent.change(input, { target: { value: "2026-12-24" } });
  await act(async () => {
    expect(await ref.current?.flush()).toBe(true);
  });
  expect(onSave).toHaveBeenCalledWith([
    { key: "checkout.delivery_date", value: "2026-12-24" },
  ]);
});
