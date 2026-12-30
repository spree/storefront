import { expect, test } from "@playwright/test";
import { addToCart, BASE_PATH, waitForHydration } from "./support";

// Created by scripts/e2e/bootstrap-spree.sh: S is sold from 48 in steps of 24,
// M in any quantity.
test("order minimums and multiples hold from the product page to the cart", async ({
  page,
}) => {
  const name = "E2E Case-Pack Tee";
  await page.goto(`${BASE_PATH}/products/e2e-case-pack-tee`);
  const main = page.getByRole("main");
  const quantity = main.getByRole("textbox", { name: "Quantity" });
  const size = (label: string) =>
    main.getByRole("button", { name: new RegExp(`^${label}\\b`) });
  await waitForHydration(size("S"));

  await size("M").click();
  await expect(quantity).toHaveValue("1");
  await size("S").click();
  await expect(quantity).toHaveValue("48");
  await expect(
    main.getByText("Minimum order: 48, then in steps of 24"),
  ).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Decrease quantity" }),
  ).toBeDisabled();

  await quantity.fill("50");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("72");
  await expect(
    main.getByText("50 can't be ordered, so we changed it to 72."),
  ).toBeVisible();

  const drawer = await addToCart(page, name);
  const drawerQuantity = drawer.getByRole("textbox", { name: "Quantity" });
  await expect(drawerQuantity).toHaveValue("72");
  await drawer.getByRole("button", { name: "Decrease quantity" }).click();
  await expect(drawerQuantity).toHaveValue("48", { timeout: 30_000 });

  await page.goto(`${BASE_PATH}/cart`);
  await expect(quantity).toHaveValue("48", { timeout: 30_000 });
  await expect(
    main.getByRole("button", { name: "Decrease quantity" }),
  ).toBeDisabled();
  await quantity.fill("73");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("96", { timeout: 30_000 });

  await main.getByRole("button", { name: `Remove ${name}` }).click();
  await expect(
    page.getByRole("heading", { name: "Your cart is empty" }),
  ).toBeVisible({ timeout: 30_000 });
});
