import { expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

const MUG = { slug: "e2e-first-party-mug", name: "E2E First-Party Mug" };
const CASE_PACK = { slug: "e2e-case-pack-tee", name: "E2E Case-Pack Tee" };
const BAKERY = { name: "E2E Bakery", street: "1 Oven Street" };
const CAFE = { name: "E2E Cafe", street: "2 Espresso Lane" };

const picker = (page: Page) =>
  page.getByRole("main").getByRole("combobox", { name: "Buying for" });

/** Chooses who the cart is for, and waits until the cart says so. */
async function buyFor(page: Page, name: string): Promise<void> {
  await waitForHydration(picker(page));
  await expect(picker(page)).toBeEnabled({ timeout: 30_000 });
  await picker(page).selectOption({ label: name });
  await expect(picker(page).locator("option:checked")).toHaveText(name);
  await expect(picker(page)).toBeEnabled({ timeout: 30_000 });
}

test.describe("buying for a company", () => {
  // One after the other: they share a customer, and so a cart.
  test.describe.configure({ mode: "default" });
  test.skip(
    process.env.E2E_COMPANY_ROLES !== "true",
    "This Spree has no company roles",
  );

  test("a buyer in two companies chooses in the cart and changes it at checkout", async ({
    page,
  }) => {
    test.slow();
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, "e2e-company-chooser@example.com", PASSWORD);
    await expect(
      page.getByRole("heading", { name: "Account Overview" }),
    ).toBeVisible({ timeout: 30_000 });
    await page.goto(`${BASE_PATH}/products/${MUG.slug}`);
    await addToCart(page, MUG.name);

    await page.goto(`${BASE_PATH}/cart`);
    await buyFor(page, BAKERY.name);
    // The choice is the cart's, not the page's.
    await page.reload();
    await expect(picker(page).locator("option:checked")).toHaveText(
      BAKERY.name,
      { timeout: 30_000 },
    );

    await page
      .getByRole("main")
      .getByRole("link", { name: /checkout/i })
      .click();
    await page.waitForURL(/\/checkout\//, { timeout: 30_000 });
    const site = ({ street }: { street: string }) =>
      page.getByRole("radio", { name: new RegExp(street) });
    const poNumber = page.getByRole("textbox", { name: /^PO number/ });
    await expect(site(BAKERY)).toBeChecked({ timeout: 30_000 });
    await poNumber.fill("PO-BAKERY");
    await poNumber.blur();

    // The other company gets its own address, and no one else's reference.
    await buyFor(page, CAFE.name);
    await expect(site(CAFE)).toBeChecked({ timeout: 30_000 });
    await expect(site(BAKERY)).toHaveCount(0);
    await expect(poNumber).toHaveValue("");

    await buyFor(page, "Myself");
    await expect(site(CAFE)).toHaveCount(0);
    await expect(poNumber).toHaveCount(0);
    // Not left filled in with the company's address.
    await expect(
      page.getByRole("textbox", { name: "Address", exact: true }),
    ).toHaveValue("");
  });

  test("the cart's order minimums follow the buyer", async ({ page }) => {
    test.skip(
      process.env.E2E_CART_QUANTITY_RULES !== "true",
      "This Spree does not look up products by id",
    );
    test.slow();
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, "e2e-company-chooser@example.com", PASSWORD);
    await expect(
      page.getByRole("heading", { name: "Account Overview" }),
    ).toBeVisible({ timeout: 30_000 });
    await page.goto(`${BASE_PATH}/products/${CASE_PACK.slug}`);
    const main = page.getByRole("main");
    const size = main.getByRole("button", { name: /^S\b/ });
    await waitForHydration(size);
    await size.click();
    await addToCart(page, CASE_PACK.name);

    await page.goto(`${BASE_PATH}/cart`);
    const rule = main.getByText("Minimum order: 48, then in steps of 24");
    await buyFor(page, "Myself");
    await expect(rule).toBeVisible();

    // Spree can't be asked for the terms of one of several companies, so the
    // cart claims none. A quantity it refuses is explained instead.
    await buyFor(page, BAKERY.name);
    await expect(rule).toHaveCount(0);
    const line = main.getByRole("listitem").filter({ hasText: CASE_PACK.name });
    const quantity = line.getByRole("textbox", { name: "Quantity" });
    const held = await quantity.inputValue();
    await line.getByRole("button", { name: "Decrease quantity" }).click();
    await expect(
      page.getByText(/cannot be ordered in that quantity/).first(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(quantity).toHaveValue(held);

    await buyFor(page, "Myself");
    await expect(rule).toBeVisible();
  });
});
