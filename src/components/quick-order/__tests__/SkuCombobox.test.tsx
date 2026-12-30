import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { SkuCombobox } from "../SkuCombobox";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

function Field({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SkuCombobox
      search={async () => []}
      value={value}
      onValueChange={setValue}
      onSelect={() => undefined}
      ariaLabel="SKU"
    />
  );
}

it("says nothing was found only after a search", async () => {
  render(<Field initial="TEE-1" />);
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  expect(screen.queryByText("noResults")).toBeNull();

  fireEvent.change(input, { target: { value: "TEE-12" } });
  expect(await screen.findByText("noResults")).toBeVisible();
});

it("keeps Enter from submitting the form while an SKU is searched for", () => {
  render(<Field />);
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "TEE-1" } });
  // False when the default action was prevented.
  expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);

  fireEvent.keyDown(input, { key: "Escape" });
  expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(true);
});
