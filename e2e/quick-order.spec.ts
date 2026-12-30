import { expect, type Locator, type Page, test } from "@playwright/test";
import { BASE_PATH, PASSWORD, signIn, waitForHydration } from "./support";

const BUYER = "e2e-company-buyer@example.com";

/** The quantity field of the cart line with this product and options. */
const quantityOf = (scope: Locator, name: string, options: string[] = []) =>
  options
    .reduce(
      (line, option) =>
        line.filter({ has: scope.page().getByText(option, { exact: true }) }),
      scope.getByRole("listitem").filter({ hasText: name }),
    )
    .getByRole("textbox", { name: "Quantity" });

const blackTee = (scope: Locator, size: string) =>
  quantityOf(scope, "E2E Two-Option Tee", ["Black", size]);

/** Opens the cart page, which reads a customer's cart anew. */
async function openCart(page: Page): Promise<Locator> {
  await page.goto(`${BASE_PATH}/cart`);
  const main = page.getByRole("main");
  await expect(
    main.getByRole("heading", { name: /^(Shopping Cart|Your cart is empty)/i }),
  ).toBeVisible({ timeout: 30_000 });
  return main;
}

/** The customer's cart outlives a run, so it may hold the item already. */
const held = async (quantity: Locator) =>
  (await quantity.count()) ? Number(await quantity.inputValue()) : 0;

test.describe("quick order", () => {
  test.skip(
    process.env.E2E_COMPANY_ROLES !== "true",
    "This Spree has no company roles",
  );

  test("a company buyer pastes a list, and the rows that fail stay with a reason", async ({
    page,
  }) => {
    test.slow();
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, BUYER, PASSWORD);
    await expect(page.getByRole("complementary")).toBeVisible({
      timeout: 30_000,
    });
    const cart = await openCart(page);
    const small = await held(blackTee(cart, "S"));
    const medium = await held(blackTee(cart, "M"));

    await page.goto(`${BASE_PATH}/account`);
    const link = page
      .getByRole("complementary")
      .getByRole("link", { name: "Quick order" });
    await waitForHydration(link);
    await link.click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Quick order" }),
    ).toBeVisible({ timeout: 30_000 });

    const list = page.getByRole("textbox", { name: "Paste a list" });
    await waitForHydration(list);
    await list.fill(
      "SKU\tQuantity\ne2e-tee-black-s\t2\nE2E-NO-SUCH-SKU\t1\nE2E-TEE-BLACK-M\t3\nE2E-CASE-PACK-S\t10",
    );
    await page
      .getByRole("button", { name: "Check and add to the list" })
      .click();
    await expect(page.getByText("This SKU doesn't exist")).toBeVisible({
      timeout: 30_000,
    });
    // 48, or 24 more when an earlier run left some in the customer's cart.
    await expect(page.getByText(/^Order at least (48|24)\./)).toBeVisible();
    await expect(page.getByRole("combobox", { name: /^SKU, row/ })).toHaveCount(
      4,
    );

    await page.getByRole("button", { name: "Add all to cart" }).click();
    await expect(
      page.getByText("2 items were added to your cart."),
    ).toBeVisible({ timeout: 30_000 });
    const left = page.getByRole("combobox", { name: /^SKU, row/ });
    await expect(left).toHaveCount(2);
    await expect(left.first()).toHaveValue("E2E-NO-SUCH-SKU");
    await expect(left.last()).toHaveValue("E2E-CASE-PACK-S");

    await openCart(page);
    await expect(blackTee(cart, "S")).toHaveValue(String(small + 2));
    await expect(blackTee(cart, "M")).toHaveValue(String(medium + 3));
  });

  test("a buyer finds an item by its name, or types its SKU", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, BUYER, PASSWORD);
    const link = page
      .getByRole("complementary")
      .getByRole("link", { name: "Quick order" });
    await waitForHydration(link);
    await link.click();

    const first = page.getByRole("combobox", { name: "SKU, row 1" });
    await waitForHydration(first);
    await first.fill("two-option");
    await page
      .getByRole("option", { name: /E2E-TEE-RED-S/ })
      .click({ timeout: 30_000 });
    await expect(first).toHaveValue("E2E-TEE-RED-S");

    const second = page.getByRole("combobox", { name: "SKU, row 2" });
    await second.fill("e2e-tee-red-m");
    await expect(
      page.getByRole("option", { name: /E2E-TEE-RED-M/ }),
    ).toBeVisible({ timeout: 30_000 });
    await second.press("Enter");
    await expect(second).toHaveValue("E2E-TEE-RED-M");
  });

  test("a customer without a company is told who quick order is for", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, "e2e-paperwork@example.com", PASSWORD);
    await expect(page.getByRole("complementary")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("link", { name: "Quick order" })).toHaveCount(
      0,
    );
    await page.goto(`${BASE_PATH}/account/quick-order`);
    await expect(
      page.getByRole("heading", { name: "Quick order is for company buyers" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("a buyer puts a company order back in the cart", async ({ page }) => {
    test.slow();
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, BUYER, PASSWORD);
    await expect(page.getByRole("complementary")).toBeVisible({
      timeout: 30_000,
    });

    const mug = (scope: Locator) => quantityOf(scope, "E2E First-Party Mug");
    const before = await held(mug(await openCart(page)));

    await page.goto(`${BASE_PATH}/account`);
    const orders = page
      .getByRole("complementary")
      .getByRole("link", { name: "Orders" });
    await waitForHydration(orders);
    await orders.click();
    await page.getByRole("link", { name: "View #R-E2E-COMPANY-2" }).click();
    const again = page.getByRole("button", { name: "Order all items again" });
    await waitForHydration(again);
    await again.click();
    const drawer = page.getByRole("dialog", { name: /^cart/i });
    await expect(mug(drawer)).toHaveValue(String(before + 1), {
      timeout: 30_000,
    });
  });
});
