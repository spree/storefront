import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addItems: vi.fn(),
  lookUpSkus: vi.fn(),
  searchVariants: vi.fn(),
  loading: false,
  cartReadFailed: false,
  cart: {
    company_id: null as string | null,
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
    cart: mocks.loading || mocks.cartReadFailed ? null : mocks.cart,
    cartKnown: !mocks.loading && !mocks.cartReadFailed,
    loading: mocks.loading,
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
  mocks.cart.items = [];
  mocks.cart.company_id = null;
  mocks.loading = false;
  mocks.cartReadFailed = false;
  addItems.mockResolvedValue([]);
  mocks.searchVariants.mockResolvedValue([]);
});

it("selects the minimum it fills in, so typing replaces it", async () => {
  mocks.searchVariants.mockResolvedValue([
    found("A", { minimum_order_quantity: 24, order_multiple: 24 }).variant,
  ]);
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
  render(<QuickOrderForm impliedCompanyId="co_own" />);
  await paste("A\t2");
  addAll();
  await screen.findByText('rowsAdded {"count":1}');
  expect(skus()).toEqual(["", "", ""]);
});

it("counts the variant's other rows and the cart towards its order rule", async () => {
  mocks.cart.items = [{ id: "li_1", variant_id: "variant_A", quantity: 6 }];
  const terms = { minimum_order_quantity: 6, order_multiple: 6 };
  lookUpSkus.mockResolvedValue([found("A", terms), found("A", terms)]);
  render(<QuickOrderForm impliedCompanyId="co_own" />);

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

it.each([
  ["applies the order rule to a cart for the implied company", "co_own", false],
  ["leaves the quantity to Spree in a cart for another company", "co_b", true],
])("%s", async (_, companyId, isSent) => {
  mocks.cart.company_id = companyId;
  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  render(<QuickOrderForm impliedCompanyId="co_own" />);
  await paste("A\t2");
  expect(screen.queryAllByText(/problems.orderAtLeast/)).toHaveLength(
    isSent ? 0 : 1,
  );
  addAll();
  await screen.findByText(isSent ? /rowsAdded/ : /rowsLeft/);
  expect(addItems).toHaveBeenCalledTimes(isSent ? 1 : 0);
});

it("names no rule before it knows which company the cart is for", async () => {
  mocks.loading = true;
  lookUpSkus.mockResolvedValue([found("A", { minimum_order_quantity: 6 })]);
  render(<QuickOrderForm impliedCompanyId={null} />);
  await paste("A\t2");
  expect(screen.queryByText(/problems/)).toBeNull();
});

it("counts the variant's other rows in the quantity it fills in", async () => {
  mocks.cart.items = [{ id: "li_1", variant_id: "variant_A", quantity: 6 }];
  const variant = found("A", { minimum_order_quantity: 6, order_multiple: 6 });
  lookUpSkus.mockResolvedValue([variant]);
  mocks.searchVariants.mockResolvedValue([variant.variant]);
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
  render(<QuickOrderForm impliedCompanyId="co_own" />);
  await paste("A\t2");
  addAll();
  expect(await screen.findByText("problems.notAdded")).toBeVisible();
  expect(skus()).toEqual(["A"]);
});

it("shows what a typed SKU names once its field is left", async () => {
  lookUpSkus.mockResolvedValue([found("A")]);
  render(<QuickOrderForm impliedCompanyId="co_own" />);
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
    render(<QuickOrderForm impliedCompanyId="co_own" />);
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

  it.each(["loading", "cartReadFailed"] as const)(
    "shows none while the cart is not known (%s)",
    async (state) => {
      mocks[state] = true;
      await showRow({ price_breaks });
      expect(screen.getByText("Product A")).toBeVisible();
      expect(screen.queryByText(/inline/)).toBeNull();
    },
  );

  it("shows none in a cart for another company", async () => {
    mocks.cart.company_id = "co_b";
    await showRow({ price_breaks });
    expect(screen.getByText("Product A")).toBeVisible();
    expect(screen.queryByText(/inline/)).toBeNull();
  });

  it.each([null, [], undefined])("shows none for %j", async (none) => {
    await showRow({ price_breaks: none });
    expect(screen.queryByText(/inline/)).toBeNull();
  });
});
