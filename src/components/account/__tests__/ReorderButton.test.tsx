import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ addItems: vi.fn() }));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: object) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ addItems: mocks.addItems }),
}));

import { ReorderButton } from "../ReorderButton";

const items = [
  { variantId: "variant_1", quantity: 2, name: "Tee" },
  { variantId: "variant_2", quantity: 1, name: "Mug" },
  { variantId: "variant_3", quantity: 9, name: "Cap" },
];
const click = () =>
  fireEvent.click(screen.getByRole("button", { name: "action" }));

beforeEach(() => vi.clearAllMocks());

it("names each item it could not add, with the reason", async () => {
  mocks.addItems.mockResolvedValue([
    { variantId: "variant_2", reason: "not_offered" },
    { variantId: "variant_3", reason: "refused", message: "Only 4 left" },
  ]);
  render(
    <ReorderButton
      items={items}
      skipped={[{ name: "Gift", reason: "gift_card" }]}
    />,
  );
  click();

  expect(await screen.findByText('added {"count":1}')).toBeVisible();
  expect(screen.getByText('notAdded {"count":3}')).toBeVisible();
  expect(
    screen.getAllByRole("listitem").map((item) => item.textContent),
  ).toEqual([
    "Gift: problems.gift_card",
    "Mug: problems.not_offered",
    "Cap: Only 4 left",
  ]);
});

it("asks for nothing when no item can be repeated", async () => {
  render(
    <ReorderButton
      items={[]}
      skipped={[{ name: "Gift", reason: "gift_card" }]}
    />,
  );
  click();
  expect(await screen.findByText('notAdded {"count":1}')).toBeVisible();
  expect(mocks.addItems).not.toHaveBeenCalled();
});

it("claims nothing when the cart could not be reached", async () => {
  mocks.addItems.mockResolvedValue(null);
  render(<ReorderButton items={items} skipped={[]} />);
  click();
  expect(await screen.findByRole("button", { name: "action" })).toBeEnabled();
  expect(screen.queryByText(/added/i)).toBeNull();
});
