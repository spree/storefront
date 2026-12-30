import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import {
  BASE_PATH,
  openFirstProduct,
  signIn,
  signUp,
  waitForHydration,
} from "./support";

/**
 * Sets who may browse the channel the storefront sells on. "" inherits the
 * store's setting, which is public. It changes the store for everyone, so this
 * spec runs in a project of its own after all the others.
 */
function setStorefrontAccess(access: string): void {
  execFileSync(
    "docker",
    [
      ...["compose", "-f", "e2e-backend/docker-compose.yml"],
      ...["exec", "-T", "-e", `ACCESS=${access}`, "web"],
      ...["bin/rails", "runner"],
      `channel = Spree::ApiKey.active.publishable.find_by!(name: 'E2E').channel
       channel.preferred_storefront_access = ENV['ACCESS'].presence
       channel.save!`,
    ],
    { stdio: "inherit" },
  );
}

/** Reloads a page until the storefront noticed the change: a minute or two. */
async function reloadUntil(
  page: Page,
  path: string,
  isReady: () => Promise<boolean>,
): Promise<void> {
  await expect
    .poll(
      async () => {
        await page.goto(path);
        // The session check of the page is what notices.
        await page.waitForTimeout(2_000);
        return isReady();
      },
      { timeout: 150_000 },
    )
    .toBe(true);
}

/** Whether the listing on screen shows its products without prices. */
async function listsWithoutPrices(page: Page): Promise<boolean> {
  const main = page.getByRole("main");
  return (
    (await main.getByRole("heading", { level: 3 }).count()) > 0 &&
    (await main.getByText(/\$\d/).count()) === 0
  );
}

test.describe.configure({ mode: "serial", timeout: 300_000 });

test.describe("storefront access", () => {
  test.afterAll(() => setStorefrontAccess(""));

  test("a store that requires sign-in sends guests to sign in and back", async ({
    page,
  }) => {
    await openFirstProduct(page, `${BASE_PATH}/products`);
    const product = new URL(page.url()).pathname;

    setStorefrontAccess("login_required");
    await reloadUntil(page, product, () =>
      page
        .getByText("Sign in to see this store's products and prices.")
        .isVisible(),
    );
    await expect(page).toHaveURL(/\/account\?redirect=/);
    // Nothing on the page leads into the catalog.
    await expect(page.locator('a[href*="/products"]')).toHaveCount(0);
    expect((await page.request.get(`${BASE_PATH}/products.md`)).status()).toBe(
      401,
    );

    // A new customer signs up without seeing the store first.
    const { email, password } = await signUp(page);
    await page.goto(product);
    await expect(
      page.getByRole("button", { name: /add to cart/i }),
    ).toBeVisible({ timeout: 30_000 });

    await page.context().clearCookies();
    await page.goto(product);
    await expect(page).toHaveURL(/\/account\?redirect=/);
    await signIn(page, email, password);
    await expect(page).toHaveURL(product, { timeout: 30_000 });
    await expect(
      page.getByRole("button", { name: /add to cart/i }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("a store that hides prices shows them after sign-in", async ({
    page,
  }) => {
    const main = page.getByRole("main");

    setStorefrontAccess("prices_hidden");
    await reloadUntil(page, `${BASE_PATH}/products`, () =>
      listsWithoutPrices(page),
    );
    const sort = main.getByRole("button", { name: "Sort" }).last();
    await waitForHydration(sort);
    await sort.click();
    await expect(page.getByRole("menuitemradio").first()).toBeVisible();
    await expect(
      page.getByRole("menuitemradio", { name: /price/i }),
    ).toHaveCount(0);

    await signUp(page);
    await page.goto(`${BASE_PATH}/products`);
    await expect(main.getByText(/\$\d/).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("a store for companies keeps prices from other customers", async ({
    page,
  }) => {
    // Both came with Spree 6.2.
    test.skip(
      process.env.E2E_COMPANY_REGISTRATION !== "true",
      "This Spree has no setting for company members only",
    );
    const main = page.getByRole("main");

    await signUp(page);
    setStorefrontAccess("company_required");
    await reloadUntil(page, `${BASE_PATH}/products`, () =>
      listsWithoutPrices(page),
    );
    await expect(
      main.getByText("Prices for registered businesses").first(),
    ).toBeVisible();

    await openFirstProduct(page, `${BASE_PATH}/products`);
    await expect(main.getByText(/buy for an active company/)).toBeVisible();
    await expect(
      main.getByRole("button", { name: /add to cart/i }),
    ).toHaveCount(0);
  });
});
