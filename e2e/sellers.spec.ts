import { expect, test } from "@playwright/test";
import { BASE_PATH, waitForHydration } from "./support";

/**
 * Seller pages, against the marketplace seller bootstrap-spree.sh seeds with
 * an about text, one policy and one product.
 */

test("the seller directory opens a seller's profile", async ({ page }) => {
  await page.goto(`${BASE_PATH}/sellers`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Sellers" }),
  ).toBeVisible({ timeout: 30_000 });

  const card = page.getByRole("link", { name: /E2E Seller/ });
  await waitForHydration(card);
  await card.click();

  await expect(
    page.getByRole("heading", { level: 1, name: "E2E Seller" }),
  ).toBeVisible({ timeout: 30_000 });
});

test("a seller's profile shows its breadcrumb, policies and products", async ({
  page,
}) => {
  await page.goto(`${BASE_PATH}/sellers/e2e-seller`);
  await expect(
    page.getByRole("heading", { level: 1, name: "E2E Seller" }),
  ).toBeVisible({ timeout: 30_000 });

  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(
    breadcrumb.getByRole("link", { name: "All sellers" }),
  ).toBeVisible();
  await expect(
    page.getByText("Mugs made for split-checkout tests."),
  ).toBeVisible();

  // The count beside the name reads "1 product" to screen readers.
  await expect(page.getByText("1 product").first()).toBeAttached();

  // A policy opens in a side sheet.
  const trigger = page.getByRole("button", { name: "E2E Seller Returns" });
  await waitForHydration(trigger);
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "E2E Seller Returns" });
  await expect(
    sheet.getByText("Return unused mugs within 30 days."),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Close policy" }).click();
  await expect(sheet).toBeHidden();

  await expect(
    page.getByRole("link", { name: /E2E Seller Mug/ }).first(),
  ).toBeVisible();
});

test("the desktop menu's Sellers panel opens a seller's profile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(BASE_PATH);
  const trigger = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Sellers", exact: true });
  await waitForHydration(trigger);
  await trigger.hover();

  await page
    .getByRole("link", { name: "E2E Seller", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "E2E Seller" }),
  ).toBeVisible({ timeout: 30_000 });
});
