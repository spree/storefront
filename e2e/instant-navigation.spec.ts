import { instant } from "@next/playwright";
import { expect, test } from "@playwright/test";
import { BASE_PATH, waitForHydration } from "./support";

// Inside `instant()` a navigation shows only what was prefetched, so these
// fail when a page starts waiting for the server before it shows anything.
test.describe("instant navigation", () => {
  test("a product the shopper points at opens with its content", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}/products`);
    const card = page.getByRole("main").getByRole("article").first();
    const link = card.getByRole("heading", { level: 3 }).getByRole("link");
    await waitForHydration(link);
    const name = (await link.textContent())?.trim() ?? "";
    await link.hover();

    await instant(page, async () => {
      await link.click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({
        timeout: 30_000,
      });
    });
  });

  test("the cart page opens without waiting for the server", async ({
    page,
  }) => {
    await page.goto(BASE_PATH);
    const link = page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Cart", exact: true });
    await waitForHydration(link);

    await instant(page, async () => {
      await link.click();
      await expect(page).toHaveURL(`${BASE_PATH}/cart`, { timeout: 30_000 });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });
  });
});
