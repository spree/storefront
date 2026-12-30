import { expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

// Created by scripts/e2e/bootstrap-spree.sh: a unit costs $20, and the buyers of
// E2E Acme pay $18 from 24 and $16 from 48. S is sold in any quantity, M from 36.
const NAME = "E2E Price-Break Tee";
const BUYER = "e2e-company-buyer@example.com";

async function openProduct(page: Page) {
  await page.goto(`${BASE_PATH}/products/e2e-price-break-tee`);
  const main = page.getByRole("main");
  const size = (label: string) =>
    main.getByRole("button", { name: new RegExp(`^${label}\\b`) });
  await waitForHydration(size("S"));
  await size("S").click();
  return {
    main,
    size,
    quantity: main.getByRole("textbox", { name: "Quantity" }),
    breaks: main.getByRole("table", { name: "Price by quantity" }),
  };
}

/** The customer's cart outlives a run, so it may hold the item already. */
async function removeFromCart(page: Page) {
  await page.goto(`${BASE_PATH}/cart`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: /^(Shopping Cart|Your cart is empty)/i }),
  ).toBeVisible({ timeout: 30_000 });
  const remove = main.getByRole("button", { name: `Remove ${NAME}` });
  for (let left = await remove.count(); left > 0; left--) {
    await waitForHydration(remove.first());
    await remove.first().click();
    await expect(remove).toHaveCount(left - 1, { timeout: 30_000 });
  }
}

test.describe("price breaks", () => {
  test.skip(
    process.env.E2E_PRICE_BREAKS !== "true",
    "This Spree does not send price breaks",
  );

  test("a company buyer sees them, and the cart charges the one shown", async ({
    page,
  }) => {
    test.slow();
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, BUYER, PASSWORD);
    await expect(page.getByRole("complementary")).toBeVisible({
      timeout: 30_000,
    });
    await removeFromCart(page);

    const { main, size, quantity, breaks } = await openProduct(page);
    await expect(breaks.getByRole("row")).toHaveText([
      "24+$18.00 each",
      "48+$16.00 each",
    ]);
    const current = breaks.locator("[aria-current=true]");
    await expect(current).toHaveCount(0);

    // M can't be ordered below 36, so its first price starts there.
    await size("M").click();
    await expect(breaks.getByRole("row")).toHaveText([
      "36+$18.00 each",
      "48+$16.00 each",
    ]);
    await size("S").click();

    await quantity.fill("24");
    await quantity.press("Enter");
    await expect(current).toHaveText("24+$18.00 each");
    await addToCart(page, NAME);

    await page.goto(`${BASE_PATH}/cart`);
    const line = main.getByRole("listitem").filter({ hasText: NAME });
    await expect(line.getByRole("textbox", { name: "Quantity" })).toHaveValue(
      "24",
      { timeout: 30_000 },
    );
    await expect(line.getByText("$18.00", { exact: true })).toBeVisible();
    await expect(line.getByText("$432.00", { exact: true })).toBeVisible();

    await page.goto(`${BASE_PATH}/account/quick-order`);
    const sku = page.getByRole("combobox", { name: "SKU, row 1" });
    await waitForHydration(sku);
    await sku.fill("E2E-PRICE-BREAK-S");
    await page
      .getByRole("option", { name: /E2E-PRICE-BREAK-S/ })
      .click({ timeout: 30_000 });
    await expect(page.getByText("24+ $18.00 · 48+ $16.00")).toBeVisible();
  });

  test("a guest sees none", async ({ page }) => {
    const { main, breaks } = await openProduct(page);
    await expect(main.getByText("$20.00", { exact: true })).toBeVisible();
    await expect(breaks).toHaveCount(0);
  });
});
