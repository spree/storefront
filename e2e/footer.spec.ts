import { expect, test } from "@playwright/test";
import { BASE_PATH } from "./support";

/**
 * The footer lists the policies the store publishes through the Store API,
 * including the extra one bootstrap-spree.sh adds to the default set.
 */
test("the footer links every policy the store publishes", async ({ page }) => {
  await page.goto(BASE_PATH);

  const footer = page.getByRole("contentinfo");
  const notice = footer.getByRole("link", { name: "E2E Store Notice" });
  await expect(notice).toBeVisible({ timeout: 30_000 });
  await expect(notice).toHaveAttribute(
    "href",
    `${BASE_PATH}/policies/e2e-store-notice`,
  );

  await notice.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "E2E Store Notice" }),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page.getByText("A store policy published for the footer tests."),
  ).toBeVisible();
});
