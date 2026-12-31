import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addItems: vi.fn(),
  lookUpSkus: vi.fn(),
  searchVariants: vi.fn(),
  cart: {
    items: [] as { id: string; variant_id: string; quantity: number }[],
  },
}));
const { addItems, lookUpSkus } = mocks;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: object) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
  useLocale: () => "en",
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    cart: mocks.cart,
    addItems: mocks.addItems,
  }),
}));
vi.mock("@/lib/data/quick-order", () => ({
  lookUpSkus: mocks.lookUpSkus,
  searchVariants: mocks.searchVariants,
}));

import { QuickOrderForm } from "../QuickOrderForm";

const found = (sku: string, terms: object = {}) => ({
  found: true,
  variant: {
    variantId: `variant_${sku}`,
    productName: `Product ${sku}`,
    sku,
    purchasable: true,
    minimum_order_quantity: 1,
    order_multiple: 1,
    ...terms,
  },
});

async function paste(text: string) {
  fireEvent.change(screen.getByLabelText("pasteLabel"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "addToList" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "addAll" })).toBeEnabled(),
  );
}
const skus = () =>
  screen
    .getAllByRole("combobox")
    .map((input) => (input as HTMLInputElement).value);
const addAll = () =>
  fireEvent.click(screen.getByRole("button", { name: "addAll" }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cart = { items: [] };
  addItems.mockResolvedValue([]);
  mocks.searchVariants.mockResolvedValue([]);
});

it("selects the minimum it fills in, so typing replaces it", async () => {
  mocks.searchVariants.mockResolvedValue([
    found("A", { minimum_order_quantity: 24, order_multiple: 24 }).variant,
  ]);
  render(<QuickOrderForm companyId={null} />);
  const sku = screen.getAllByRole("combobox")[0];
  fireEvent.focus(sku);
  fireEvent.change(sku, { target: { value: "Product" } });
  fireEvent.click(await screen.findByRole("button", { name: /Product A/ }));

  const quantity = screen.getByRole<HTMLInputElement>("textbox", {
    name: 'quantityOfRow {"row":1}',
  });
  expect(quantity).toHaveFocus();
  expect(quantity).toHaveValue("24");
  expect([quantity.selectionStart, quantity.selectionEnd]).toEqual([0, 2]);
});

it("adds the rows that work and keeps the others with their reasons", async () => {
  lookUpSkus.mockResolvedValue([
    found("A"),
    { found: false, reason: "unknown" },
    found("C", { purchasable: false }),
    found("D"),
    found("E"),
  ]);
  render(<QuickOrderForm companyId={null} />);
  await paste("A\t2\nB\t1\nC\t1\nD\tmany\nE\t3");
  expect(screen.getByText("problems.unknown")).toBeVisible();

  addItems.mockResolvedValue([
    { variantId: "variant_E", reason: "refused", message: "Only 2 left" },
  ]);
  // The unknown SKU is looked up again: it may have been a passing problem.
  lookUpSkus.mockResolvedValue([{ found: false, reason: "unknown" }]);
  addAll();

  await screen.findByText("Only 2 left");
  expect(addItems).toHaveBeenCalledExactlyOnceWith([
    { variantId: "variant_A", quantity: 2 },
    { variantId: "variant_E", quantity: 3 },
  ]);
  expect(skus()).toEqual(["B", "C", "D", "E"]);
  expect(screen.getByText("problems.unavailable")).toBeVisible();
  expect(screen.getByText("problems.quantity")).toBeVisible();
  expect(screen.getByText('rowsAdded {"count":1}')).toBeVisible();
  expect(screen.getByText('rowsLeft {"count":4}')).toBeVisible();
});

it("empties the form once everything was added", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  addAll();
  await screen.findByText('rowsAdded {"count":1}');
  expect(skus()).toEqual(["", "", ""]);
});

it("counts the variant's other rows and the cart towards its order rule", async () => {
  mocks.cart.items = [{ id: "li_1", variant_id: "variant_A", quantity: 6 }];
  const terms = { minimum_order_quantity: 6, order_multiple: 6 };
  lookUpSkus.mockResolvedValue([found("A", terms), found("A", terms)]);
  render(<QuickOrderForm companyId={null} />);

  // 6 in the cart, 4 and 2 here: a total of 12.
  await paste("A\t4\nA\t2");
  expect(screen.queryByText(/problems/)).toBeNull();

  fireEvent.change(
    screen.getByRole("textbox", { name: 'quantityOfRow {"row":2}' }),
    { target: { value: "3" } },
  );
  addAll();
  // Either row can put it right alone: 3 and 3 or 9 and 3, 4 and 2 or 4 and 8.
  await screen.findByText(
    'problems.orderEither {"lower":3,"higher":9,"held":6}',
  );
  screen.getByText('problems.orderEither {"lower":2,"higher":8,"held":6}');
  expect(addItems).not.toHaveBeenCalled();
});

it("looks the rows up again when another company is chosen", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  const { rerender } = render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  expect(screen.queryByText(/problems/)).toBeNull();

  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  rerender(<QuickOrderForm companyId="co_b" />);
  expect(await screen.findByText(/problems.orderAtLeast/)).toBeVisible();
  expect(lookUpSkus).toHaveBeenCalledTimes(2);
});

it("looks up what the company before could not order", async () => {
  lookUpSkus.mockResolvedValue([{ found: false, reason: "unknown" }]);
  const { rerender } = render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  expect(screen.getByText("problems.unknown")).toBeVisible();

  lookUpSkus.mockResolvedValue([found("A")]);
  rerender(<QuickOrderForm companyId="co_b" />);
  expect(await screen.findByText("Product A")).toBeVisible();
  expect(screen.queryByText("problems.unknown")).toBeNull();
});

it("looks up the rows left when adding shows another company's cart", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  const { rerender } = render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  let answer = (_: unknown[]) => {};
  addItems.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  addAll();
  await waitFor(() => expect(addItems).toHaveBeenCalled());
  // The cart comes back while the form still waits for its answer.
  rerender(<QuickOrderForm companyId="co_b" />);
  answer([{ variantId: "variant_A", reason: "refused", message: "No" }]);
  expect(await screen.findByText(/problems.orderAtLeast/)).toBeVisible();
});

it("judges the quantity as it is once the new company's terms are in", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  const { rerender } = render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  let answer = (_: unknown[]) => {};
  lookUpSkus.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  rerender(<QuickOrderForm companyId="co_b" />);
  await waitFor(() => expect(lookUpSkus).toHaveBeenCalledTimes(2));
  fireEvent.change(
    screen.getByRole("textbox", { name: 'quantityOfRow {"row":1}' }),
    { target: { value: "6" } },
  );
  answer([found("A", { minimum_order_quantity: 6 })]);
  expect(await screen.findByText("Product A")).toBeVisible();
  expect(screen.queryByText(/problems/)).toBeNull();
});

it("ignores what was found for the company before", async () => {
  let answer = (_: unknown[]) => {};
  lookUpSkus.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  const { rerender } = render(<QuickOrderForm companyId={null} />);
  fireEvent.change(screen.getByLabelText("pasteLabel"), {
    target: { value: "A\t2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "addToList" }));
  rerender(<QuickOrderForm companyId="co_b" />);
  answer([found("A")]);
  expect(await screen.findByText(/problems.orderAtLeast/)).toBeVisible();
});

it("applies the order rule before the cart is known", async () => {
  mocks.cart = null as never;
  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  expect(screen.getByText(/problems.orderAtLeast/)).toBeVisible();
});

it("counts the variant's other rows in the quantity it fills in", async () => {
  mocks.cart.items = [{ id: "li_1", variant_id: "variant_A", quantity: 6 }];
  const variant = found("A", { minimum_order_quantity: 6, order_multiple: 6 });
  lookUpSkus.mockResolvedValue([variant]);
  mocks.searchVariants.mockResolvedValue([variant.variant]);
  render(<QuickOrderForm companyId={null} />);
  await paste("A\t4");
  fireEvent.click(screen.getByRole("button", { name: "addRow" }));

  const sku = screen.getAllByRole("combobox")[1];
  fireEvent.focus(sku);
  fireEvent.change(sku, { target: { value: "Product" } });
  fireEvent.click(await screen.findByRole("button", { name: /Product A/ }));
  // 6 in the cart, 4 in the first row and 2 here: a total of 12.
  expect(
    screen.getByRole("textbox", { name: 'quantityOfRow {"row":2}' }),
  ).toHaveValue("2");
});

it("leaves Enter to an input method that is still composing", async () => {
  mocks.searchVariants.mockResolvedValue([found("A").variant]);
  render(<QuickOrderForm companyId={null} />);
  const sku = screen.getAllByRole("combobox")[0];
  fireEvent.focus(sku);
  fireEvent.change(sku, { target: { value: "Product" } });
  await screen.findByRole("button", { name: /Product A/ });
  fireEvent.keyDown(sku, { key: "Enter", isComposing: true });
  expect(sku).toHaveValue("Product");
  fireEvent.keyDown(sku, { key: "Enter" });
  expect(sku).toHaveValue("A");
});

it("takes no suggestion while a pasted list is checked", async () => {
  mocks.searchVariants.mockResolvedValue([found("A").variant]);
  lookUpSkus.mockReturnValue(new Promise(() => {}));
  render(<QuickOrderForm companyId={null} />);
  const sku = screen.getAllByRole("combobox")[0];
  fireEvent.focus(sku);
  fireEvent.change(sku, { target: { value: "Product" } });
  const option = await screen.findByRole("button", { name: /Product A/ });
  fireEvent.change(screen.getByLabelText("pasteLabel"), {
    target: { value: "B\t1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "addToList" }));
  expect(option).toBeDisabled();
});

it("keeps every row when the cart could not be reached", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  addItems.mockResolvedValue(null);
  render(<QuickOrderForm companyId={null} />);
  await paste("A\t2");
  addAll();
  expect(await screen.findByText("problems.notAdded")).toBeVisible();
  expect(skus()).toEqual(["A"]);
});

it("shows what a typed SKU names once its field is left", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  render(<QuickOrderForm companyId={null} />);
  const [input] = screen.getAllByRole("combobox");
  fireEvent.change(input, { target: { value: "A" } });
  fireEvent.blur(input);
  expect(await screen.findByText("Product A")).toBeVisible();
  expect(lookUpSkus).toHaveBeenCalledExactlyOnceWith(["A"]);
});

describe("price breaks", () => {
  const price_breaks = [
    { min_quantity: 24, amount: "18.00", currency: "USD" },
    { min_quantity: 48, amount: "16.00", currency: "USD" },
  ];
  const inline = (quantity: number, price: string) =>
    `inline ${JSON.stringify({ quantity, price })}`;
  const showRow = async (terms: object) => {
    lookUpSkus.mockResolvedValue([found("A", terms)]);
    render(<QuickOrderForm companyId={null} />);
    await paste("A\t48");
  };

  it("lists them under the SKU they belong to", async () => {
    await showRow({ price_breaks });
    expect(
      screen.getByText(`${inline(24, "$18.00")} · ${inline(48, "$16.00")}`),
    ).toBeVisible();
  });

  it("starts at the variant's minimum", async () => {
    await showRow({ price_breaks, minimum_order_quantity: 48 });
    expect(screen.getByText(inline(48, "$16.00"))).toBeVisible();
  });

  it.each([null, [], undefined])("shows none for %j", async (none) => {
    await showRow({ price_breaks: none });
    expect(screen.queryByText(/inline/)).toBeNull();
  });
});
