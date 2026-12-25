import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { SortMenu } from "@/components/products/filters/SortMenu";
// Loaded on demand by the component; imported here so no test waits for it.
import "@/components/products/filters/SortMenuList";

const sortOptions = [
  { id: "a", label: "First" },
  { id: "b", label: "Second" },
  { id: "c", label: "Third" },
];

function renderMenu() {
  const onSortChange = vi.fn();
  render(
    <SortMenu
      sortOptions={sortOptions}
      activeSortBy="a"
      onSortChange={onSortChange}
    />,
  );
  return { onSortChange, button: screen.getByRole("button", { name: "sort" }) };
}

describe("SortMenu", () => {
  it("opens on a click and reports the order picked", async () => {
    const user = userEvent.setup();
    const { button, onSortChange } = renderMenu();
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);
    const items = await screen.findAllByRole("menuitemradio");
    expect(button).toHaveAttribute("aria-expanded", "true");
    await user.click(items[1]);

    expect(onSortChange).toHaveBeenCalledWith("b");
  });

  it("closes when its button is pressed again, and opens on the next press", async () => {
    const user = userEvent.setup();
    const { button } = renderMenu();

    for (const expanded of ["true", "false", "true", "false"]) {
      await user.click(button);
      await waitFor(() =>
        expect(button).toHaveAttribute("aria-expanded", expanded),
      );
    }
  });

  it.each([
    ["{Enter}", 0],
    ["{ArrowDown}", 0],
    ["{ArrowUp}", 2],
  ])(
    "moves focus into the menu on %s and back on Escape",
    async (key, index) => {
      const user = userEvent.setup();
      const { button } = renderMenu();
      button.focus();

      await user.keyboard(key);
      const items = await screen.findAllByRole("menuitemradio");
      await waitFor(() => expect(items[index]).toHaveFocus());

      await user.keyboard("{Escape}");
      await waitFor(() => expect(button).toHaveFocus());
      expect(button).toHaveAttribute("aria-expanded", "false");
    },
  );
});
