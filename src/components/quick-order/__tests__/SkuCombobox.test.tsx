import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import type { VariantSuggestion } from "@/lib/quick-order";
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

const suggestion = (sku: string, purchasable = true) =>
  ({
    variantId: sku,
    productName: `Product ${sku}`,
    sku,
    purchasable,
  }) as VariantSuggestion;

function setup(found: VariantSuggestion[]) {
  const onSelect = vi.fn();
  const onResolve = vi.fn();
  render(
    <SkuCombobox
      search={async () => found}
      value="product"
      onValueChange={() => undefined}
      onSelect={onSelect}
      onResolve={onResolve}
      ariaLabel="SKU"
    />,
  );
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "product t" } });
  return { input, onSelect, onResolve };
}

it("takes the best match on Enter, or the one highlighted", async () => {
  const { input, onSelect } = setup([suggestion("A"), suggestion("B", false)]);
  await screen.findByText("Product A");
  expect(screen.getByText(/outOfStock/)).toHaveTextContent("B · outOfStock");

  fireEvent.keyDown(input, { key: "Enter" });
  expect(onSelect).toHaveBeenLastCalledWith(suggestion("A"));

  fireEvent.change(input, { target: { value: "product to" } });
  await screen.findByText("Product B");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onSelect).toHaveBeenLastCalledWith(suggestion("B", false));
});

it("has the text looked up when the buyer leaves without picking", async () => {
  const { input, onSelect, onResolve } = setup([suggestion("A")]);
  fireEvent.blur(input);
  await waitFor(() => expect(onResolve).toHaveBeenCalledOnce());
  expect(onSelect).not.toHaveBeenCalled();
});

it("has a scanned SKU looked up when Enter comes before the suggestions", () => {
  const { input, onResolve } = setup([suggestion("A")]);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onResolve).toHaveBeenCalledOnce();
});

it("drops what it found once the catalog is another company's", async () => {
  const search = vi.fn().mockResolvedValue([suggestion("A")]);
  const field = (catalog: string) => (
    <SkuCombobox
      search={search}
      catalog={catalog}
      value="product t"
      onValueChange={() => undefined}
      onSelect={() => undefined}
      ariaLabel="SKU"
    />
  );
  const { rerender } = render(field("comp_1"));
  const input = screen.getByRole("combobox");
  fireEvent.change(input, { target: { value: "product to" } });
  await screen.findByText("Product A");

  search.mockResolvedValue([suggestion("B")]);
  rerender(field("comp_2"));
  expect(await screen.findByText("Product B")).toBeVisible();
  expect(screen.queryByText("Product A")).toBeNull();

  // Closed, it searches for nothing and has nothing left to offer.
  fireEvent.keyDown(input, { key: "Escape" });
  rerender(field("comp_1"));
  fireEvent.focus(input);
  expect(screen.queryByText("Product B")).toBeNull();
  expect(search).toHaveBeenCalledTimes(2);
});

it("ignores a search that was still running when a match was picked", async () => {
  let answer = (_: VariantSuggestion[]) => {};
  const search = vi.fn().mockResolvedValueOnce([suggestion("A")]);
  search.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const field = (catalog: string) => (
    <SkuCombobox
      search={search}
      catalog={catalog}
      value="product t"
      onValueChange={() => undefined}
      onSelect={() => undefined}
      ariaLabel="SKU"
    />
  );
  const { rerender } = render(field("comp_1"));
  const input = screen.getByRole("combobox");
  fireEvent.change(input, { target: { value: "product to" } });
  const match = await screen.findByRole("button", { name: /Product A/ });

  // Typed on and picked before the next search has started.
  fireEvent.change(input, { target: { value: "product top" } });
  fireEvent.click(match);
  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(search).toHaveBeenCalledOnce();

  // Picked nothing: the running search is dropped with the catalog.
  fireEvent.change(input, { target: { value: "product tops" } });
  await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
  fireEvent.keyDown(input, { key: "Escape" });
  rerender(field("comp_2"));
  await act(async () => answer([suggestion("OLD")]));
  fireEvent.focus(input);
  expect(screen.queryByText("Product OLD")).toBeNull();
});
