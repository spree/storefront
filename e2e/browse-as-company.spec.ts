import { expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  PASSWORD,
  removeFromCart,
  signIn,
  waitForHydration,
} from "./support";

// Created by scripts/e2e/bootstrap-spree.sh: the tray costs $20. E2E Bakery pays
// $15, $13 from 24, and orders at least 6. E2E Cafe has no terms of its own.
const TRAY = { slug: "e2e-bakery-tray", name: "E2E Bakery Tray" };
const BUYER = "e2e-company-browser@example.com";
const BUYER_WITH_ONE = "e2e-company-single@example.com";

const picker = (page: Page) =>
  page.getByRole("banner").getByRole("combobox", { name: "Buying for" });
const price = (page: Page, amount: string) =>
  page.getByRole("main").getByText(amount, { exact: true }).first();

async function browseFor(page: Page, name: string, select = picker(page)) {
  await waitForHydration(select);
  await expect(select).toBeEnabled({ timeout: 30_000 });
  await select.selectOption({ label: name });
  await expect(select).toBeEnabled({ timeout: 30_000 });
  await expect(select.locator("option:checked")).toHaveText(name);
}

async function signInAsBuyer(page: Page, email = BUYER) {
  await page.goto(`${BASE_PATH}/account`);
  await signIn(page, email, PASSWORD);
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });
}

test.describe("browsing as a company", () => {
  // One after the other: they share a customer, and so a cart.
  test.describe.configure({ mode: "default" });
  test.skip(
    process.env.E2E_BROWSE_AS_COMPANY !== "true",
    "This Spree does not take a company with a catalog read",
  );

  test("a buyer in two companies sees each one's terms before the cart", async ({
    page,
  }) => {
    test.slow();
    // Wide enough for the bar above the header to hold the choice.
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAsBuyer(page);
    await removeFromCart(page, TRAY.name);
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    await browseFor(page, "Myself");
    const breaks = page.getByRole("table", { name: "Price by quantity" });
    await expect(price(page, "$20.00")).toBeVisible({ timeout: 30_000 });
    await expect(breaks).toHaveCount(0);

    // The open page follows the choice, and so do the others.
    await browseFor(page, "E2E Bakery");
    await expect(price(page, "$15.00")).toBeVisible({ timeout: 30_000 });
    await expect(breaks.getByRole("row")).toHaveText(["24+$13.00 each"]);
    await expect(
      page.getByRole("main").getByRole("textbox", { name: "Quantity" }),
    ).toHaveValue("6");
    await page.goto(`${BASE_PATH}/products?q=bakery+tray`);
    await expect(price(page, "$15.00")).toBeVisible({ timeout: 30_000 });

    // The cart is for the same company, at the price the page showed.
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    await addToCart(page, TRAY.name);
    await page.goto(`${BASE_PATH}/cart`);
    const main = page.getByRole("main");
    const inCart = main.getByRole("combobox", { name: "Buying for" });
    await expect(inCart.locator("option:checked")).toHaveText("E2E Bakery", {
      timeout: 30_000,
    });
    await expect(price(page, "$15.00")).toBeVisible();

    // Changed in the cart, it is changed everywhere.
    await browseFor(page, "E2E Cafe", inCart);
    await expect(picker(page).locator("option:checked")).toHaveText("E2E Cafe");
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    await expect(price(page, "$20.00")).toBeVisible({ timeout: 30_000 });
    await expect(breaks).toHaveCount(0);
  });

  test("the menu on a phone holds the choice", async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAsBuyer(page);
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    const open = page.getByRole("button", { name: "Open menu" });
    await waitForHydration(open);
    await open.click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await browseFor(
      page,
      "E2E Bakery",
      menu.getByRole("combobox", { name: "Buying for" }),
    );
    await page.keyboard.press("Escape");
    await expect(price(page, "$15.00")).toBeVisible({ timeout: 30_000 });
  });

  test("a buyer with one company sees its name and no choice", async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInAsBuyer(page, BUYER_WITH_ONE);
    const name = page.getByText("Buying for E2E Cafe");
    await expect(page.getByRole("banner").filter({ has: name })).toBeVisible();
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    await expect(name.filter({ visible: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(picker(page)).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const open = page.getByRole("button", { name: "Open menu" });
    await waitForHydration(open);
    await open.click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expect(menu.getByText("Buying for E2E Cafe")).toBeVisible();

    // Signed out on the same page, nobody is bought for any more. The full name,
    // because the sign-in page asks "Buying for a business?".
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_PATH}/account`);
    const signOut = page.getByRole("button", { name: "Sign Out" });
    await waitForHydration(signOut);
    await signOut.click();
    await expect(
      page.getByRole("heading", { name: "Sign In", exact: true }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(name).toHaveCount(0, { timeout: 30_000 });
  });

  test("a guest is offered no choice", async ({ page }) => {
    await page.goto(`${BASE_PATH}/products/${TRAY.slug}`);
    await expect(price(page, "$20.00")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Buying for")).toHaveCount(0);
  });
});
