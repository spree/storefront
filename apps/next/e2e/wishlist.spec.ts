import { expect, type Page, test } from "@playwright/test";
import {
  BASE_PATH,
  openFirstProduct,
  signIn,
  signUp,
  waitForHydration,
} from "./support";

/** The product page's heart, named after the product and what it will do. */
function heart(page: Page, name: string, action: "save" | "remove") {
  return page.getByRole("button", {
    name:
      action === "save"
        ? `Save ${name} to wishlist`
        : `Remove ${name} from wishlist`,
    exact: true,
  });
}

test.describe("wishlist", () => {
  test.use({ viewport: { width: 1440, height: 1000 } });

  test("a guest is asked to sign in before saving", async ({ page }) => {
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    const productUrl = new URL(page.url()).pathname;

    const save = heart(page, name, "save").first();
    await waitForHydration(save);
    await save.click();

    const dialog = page.getByRole("dialog", {
      name: "Sign in to save items to your wishlist",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      `${BASE_PATH}/account?redirect=${encodeURIComponent(productUrl)}`,
    );
    await expect(
      dialog.getByRole("link", { name: "Create account" }),
    ).toHaveAttribute(
      "href",
      `${BASE_PATH}/account/register?redirect=${encodeURIComponent(productUrl)}`,
    );
  });

  test("a customer signs in from the prompt, saves a product and removes it", async ({
    page,
  }) => {
    const { email, password } = await signUp(page);
    await page.context().clearCookies();

    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    const productUrl = page.url();

    // Signing in from the prompt comes back to the product.
    const guestSave = heart(page, name, "save").first();
    await waitForHydration(guestSave);
    await guestSave.click();
    await page
      .getByRole("dialog", { name: "Sign in to save items to your wishlist" })
      .getByRole("link", { name: "Sign in" })
      .click();
    await signIn(page, email, password);
    await expect(page).toHaveURL(productUrl, { timeout: 30_000 });

    const save = heart(page, name, "save").first();
    await waitForHydration(save);
    await save.click();
    const saved = heart(page, name, "remove").first();
    await expect(saved).toHaveAttribute("aria-pressed", "true", {
      timeout: 30_000,
    });

    // The header heart counts the saved item and opens the wishlist.
    const headerLink = page.getByRole("banner").getByRole("link", {
      name: "Wishlist",
      exact: true,
    });
    await expect(headerLink).toContainText("1", { timeout: 30_000 });
    await headerLink.click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Wishlist" }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();

    const remove = heart(page, name, "remove").first();
    await waitForHydration(remove);
    await remove.click();
    await expect(page.getByText("Your wishlist is empty")).toBeVisible({
      timeout: 30_000,
    });

    // The removal reached the Store API, not just the page.
    await page.reload();
    await expect(page.getByText("Your wishlist is empty")).toBeVisible({
      timeout: 30_000,
    });
  });
});
