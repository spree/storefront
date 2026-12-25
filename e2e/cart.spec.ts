import { expect, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  openFirstProduct,
  waitForHydration,
} from "./support";

test.describe("cart page", () => {
  test("an empty cart points back to the catalog", async ({ page }) => {
    await page.goto(`${BASE_PATH}/cart`);
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible({ timeout: 30_000 });

    const continueShopping = page.getByRole("link", {
      name: "Continue Shopping",
    });
    await waitForHydration(continueShopping);
    await continueShopping.click();
    await expect(page).toHaveURL(/\/products$/);
  });

  test("a customer changes the quantity and removes the item", async ({
    page,
  }) => {
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    await addToCart(page, name);

    await page.goto(`${BASE_PATH}/cart`);
    await expect(
      page.getByRole("heading", { name: "Shopping Cart" }),
    ).toBeVisible({ timeout: 30_000 });
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name })).toBeVisible();

    const subtotal = main
      .getByRole("term")
      .filter({ hasText: /^Subtotal$/ })
      .locator("xpath=following-sibling::*[1]");
    const initialSubtotal = (await subtotal.textContent())?.trim() ?? "";

    const increase = main.getByRole("button", { name: "Increase quantity" });
    await waitForHydration(increase);
    await increase.click();
    await expect(main.getByRole("textbox", { name: "Quantity" })).toHaveValue(
      "2",
      { timeout: 30_000 },
    );
    await expect(subtotal).not.toHaveText(initialSubtotal, { timeout: 30_000 });

    await expect(
      main.getByRole("link", { name: "Proceed to Checkout" }),
    ).toBeVisible();

    await main.getByRole("button", { name: `Remove ${name}` }).click();
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible({ timeout: 30_000 });
  });
});

test.describe("cart drawer", () => {
  test("Escape while typing a quantity drops the edit and keeps the drawer open", async ({
    page,
  }) => {
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    const drawer = await addToCart(page, name);

    const quantity = drawer.getByRole("textbox", { name: "Quantity" });
    await quantity.fill("5");
    await quantity.press("Escape");

    await expect(drawer).toBeVisible();
    await expect(quantity).toHaveValue("1");

    // With no edit open, Escape still closes the drawer.
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("an added item is confirmed when the drawer can't load", async ({
    page,
  }) => {
    await openFirstProduct(page, `${BASE_PATH}/products`);
    const add = page.getByRole("button", { name: "Add to Cart" }).first();
    await waitForHydration(add);
    // The page has its code by now; what the click downloads is the drawer.
    await page.waitForLoadState("networkidle");
    await page.route(/\/_next\/static\/chunks\//, (route) => route.abort());
    await add.click();

    await expect(page.getByText("Added to your cart")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});
