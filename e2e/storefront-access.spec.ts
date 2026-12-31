import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import {
  BASE_PATH,
  formWithButton,
  openFirstProduct,
  PASSWORD,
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

/**
 * Marks the customer field "Member code" required, or optional again as the
 * other specs need it.
 */
function requireMemberCode(required: boolean): void {
  execFileSync(
    "docker",
    [
      ...["compose", "-f", "e2e-backend/docker-compose.yml"],
      ...["exec", "-T", "-e", `REQUIRED=${required}`, "web"],
      ...["bin/rails", "runner"],
      `field = Spree::Store.default.custom_field_definitions.find_by!(namespace: 'e2e', key: 'member_code')
       field.update!(validations: { regex: '[A-Z]{3}[0-9]{3}', required: ENV['REQUIRED'] == 'true' })`,
    ],
    { stdio: "inherit" },
  );
}

/** Turns the store's seller pages on, as the bootstrap script does, or off. */
function showSellers(shown: boolean): void {
  execFileSync(
    "docker",
    [
      ...["compose", "-f", "e2e-backend/docker-compose.yml"],
      ...["exec", "-T", "-e", `SHOWN=${shown}`, "web"],
      ...["bin/rails", "runner"],
      "Spree::Store.default.update!(preferred_seller_pages: ENV['SHOWN'] == 'true')",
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
    const { email, password } = await signUp(page);
    await page.context().clearCookies();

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

    await signIn(page, email, password);
    await expect(page).toHaveURL(product, { timeout: 30_000 });
    await expect(
      page.getByRole("button", { name: /add to cart/i }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test.describe("signing up where the store requires sign-in", () => {
    test.skip(
      process.env.E2E_CLOSED_SIGN_UP !== "true",
      "This Spree keeps the terms and the sign-up fields from guests",
    );
    test.beforeAll(() => {
      requireMemberCode(true);
      setStorefrontAccess("login_required");
    });
    test.afterAll(() => requireMemberCode(false));

    test("a guest reads the terms and signs up with the required fields", async ({
      page,
    }) => {
      await reloadUntil(page, `${BASE_PATH}/products`, async () =>
        /\/account\?redirect=/.test(page.url()),
      );

      await page.goto(`${BASE_PATH}/account/register`);
      const form = formWithButton(page, "Create Account");
      await waitForHydration(form);
      const opened = page.waitForEvent("popup");
      await form.getByRole("link", { name: "Terms of Service" }).click();
      const terms = await opened;
      await expect(
        terms.getByRole("heading", { level: 1, name: "Terms of Service" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(terms).toHaveURL(/\/policies\/terms-of-service$/);
      await expect(
        terms
          .getByRole("contentinfo")
          .getByRole("link", { name: "Terms of Service" }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(terms.locator('a[href*="/products"]')).toHaveCount(0);
      await terms.close();

      const fill = (name: string | RegExp, value: string) =>
        form.getByRole("textbox", { name, exact: true }).fill(value);
      await fill("First name", "Ada");
      await fill("Last name", "Lovelace");
      await fill("Email", `e2e-${crypto.randomUUID()}@example.com`);
      await fill("Password", PASSWORD);
      await fill("Confirm Password", PASSWORD);
      await fill(/^Member code/, "ABC123");
      await form.getByRole("checkbox", { name: /i agree/i }).check();
      await form.getByRole("button", { name: "Create Account" }).click();
      await expect(
        page.getByRole("heading", { name: "Account Overview" }),
      ).toBeVisible({ timeout: 30_000 });

      await openFirstProduct(page, `${BASE_PATH}/products`);
    });

    test("a guest signs their company up with its required fields", async ({
      page,
    }) => {
      const company = `E2E Closed ${crypto.randomUUID().slice(0, 8)}`;
      await page.goto(`${BASE_PATH}/account/register/business`);
      const form = formWithButton(page, "Create business account");
      await waitForHydration(form);
      const fill = (name: string | RegExp, value: string) =>
        form.getByRole("textbox", { name, exact: true }).fill(value);
      await fill("First name", "Hana");
      await fill("Last name", "Harbor");
      await fill("Email", `e2e-${crypto.randomUUID()}@example.com`);
      await fill("Password", PASSWORD);
      await fill("Confirm Password", PASSWORD);
      await fill(/^Member code/, "ABC123");
      await fill("Company name", company);
      await fill(/Industry/, "Shipping");
      await form.getByRole("checkbox", { name: /i agree/i }).check();
      await form
        .getByRole("button", { name: "Create business account" })
        .click();

      await expect(
        page.getByRole("heading", { level: 1, name: company }),
      ).toBeVisible({ timeout: 30_000 });
    });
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

test.describe("seller pages", () => {
  test.skip(
    process.env.E2E_SELLER_PAGES !== "true",
    "This Spree has no setting for seller pages",
  );
  test.afterAll(() => showSellers(true));

  test("a store that stops showing sellers leaves none, and brings them back", async ({
    page,
  }) => {
    const directory = `${BASE_PATH}/sellers`;
    const product = `${BASE_PATH}/products/e2e-seller-mug`;
    const status = async () => (await page.request.get(directory)).status();
    const soldBy = page.getByText("Sold by E2E Seller");
    const links = page.locator(`a[href="${directory}"]`);

    showSellers(true);
    await reloadUntil(page, product, () => soldBy.isVisible());
    expect(await status()).toBe(200);

    showSellers(false);
    await reloadUntil(page, product, async () => !(await soldBy.isVisible()));
    await expect(
      page.getByRole("heading", { level: 1, name: "E2E Seller Mug" }),
    ).toBeVisible();
    await expect(links).toHaveCount(0);
    await expect.poll(status, { timeout: 90_000 }).toBe(404);
    expect((await page.request.get(`${directory}/e2e-seller`)).status()).toBe(
      404,
    );

    showSellers(true);
    await reloadUntil(page, product, () => soldBy.isVisible());
    await expect(links.first()).toBeAttached();
    await expect.poll(status, { timeout: 90_000 }).toBe(200);
  });
});
