import { expect, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

// Created by scripts/e2e/bootstrap-spree.sh: a customer whose orders must come
// to $100, and a $20 product. Their cart outlives a test run, so the quantity
// is always set.
test("the cart says how much is missing to reach the order minimum", async ({
  page,
}) => {
  await page.goto(`${BASE_PATH}/account`);
  await signIn(page, "e2e-order-minimum@example.com", PASSWORD);
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto(`${BASE_PATH}/products/e2e-case-pack-tee`);
  const main = page.getByRole("main");
  const size = main.getByRole("button", { name: /^M\b/ });
  await waitForHydration(size);
  await size.click();
  const drawer = await addToCart(page, "E2E Case-Pack Tee");
  const drawerQuantity = drawer.getByRole("textbox", { name: "Quantity" });
  await drawerQuantity.fill("1");
  await drawerQuantity.press("Enter");
  await expect(
    drawer.getByText("Add $80.00 more to reach the $100.00 order minimum."),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto(`${BASE_PATH}/cart`);
  await expect(
    main.getByText("Add $80.00 more to reach the $100.00 order minimum."),
  ).toBeVisible({ timeout: 30_000 });
  const quantity = main.getByRole("textbox", { name: "Quantity" });
  await quantity.fill("5");
  await quantity.press("Enter");
  await expect(main.getByText(/order minimum/)).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(quantity).toHaveValue("5");
});
