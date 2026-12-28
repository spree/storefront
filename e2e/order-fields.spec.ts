import { expect, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  fillShippingAddress,
  payWithStripeTestCard,
  signUp,
  skipWithoutStripe,
} from "./support";

test("dates given at checkout show on the placed order and in the account", async ({
  page,
}) => {
  skipWithoutStripe();
  test.setTimeout(300_000);
  await signUp(page);

  // The product and the order fields are seeded by scripts/e2e/bootstrap-spree.sh.
  const product = { slug: "e2e-first-party-mug", name: "E2E First-Party Mug" };
  await page.goto(`${BASE_PATH}/products/${product.slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: product.name }),
  ).toBeVisible({ timeout: 30_000 });
  const drawer = await addToCart(page, product.name);
  const checkoutLink = drawer.getByRole("link", { name: /^checkout$/i });
  let checkoutHref = "";
  await expect(async () => {
    checkoutHref =
      (await checkoutLink.getAttribute("href", { timeout: 3_000 })) ?? "";
    expect(checkoutHref).toBeTruthy();
  }).toPass({ timeout: 30_000 });
  await page.goto(checkoutHref);

  await expect(page.getByLabel(/country/i)).toHaveCount(1, { timeout: 20_000 });
  await fillShippingAddress(page);
  await page.getByRole("heading", { name: /shipping method/i }).click();
  const firstRate = page.getByRole("radio").first();
  await expect(firstRate).toBeVisible({ timeout: 30_000 });
  await firstRate.check();

  // One date picked in the calendar, the other typed with its time.
  const day = page.getByRole("textbox", { name: /^Preferred day/ });
  await day.fill("06/01/2030");
  await day.press("Enter");
  await page
    .getByRole("button", { name: "Preferred day: choose a date" })
    .click();
  await page.getByRole("gridcell", { name: /June 14, 2030/ }).click();
  await expect(day).toHaveValue("06/14/2030");

  const callAt = page.getByRole("textbox", { name: /^Call me at/ });
  await callAt.fill("06/15/2030");
  await callAt.press("Enter");
  await page
    .getByRole("group", { name: "Call me at: time" })
    .getByRole("spinbutton")
    .first()
    .click();
  await page.keyboard.type("0230p");

  await payWithStripeTestCard(page, { signedIn: true });

  // From the completion's own answer, then from the server after a reload.
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(page.getByText("Jun 14, 2030")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/June 15, 2030.*02:30 PM/)).toBeVisible();
  }

  await page.goto(`${BASE_PATH}/account/orders`);
  await page.locator('a[href*="/account/orders/"]').first().click();
  await expect(page.getByText("Jun 14, 2030")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/June 15, 2030.*02:30 PM/)).toBeVisible();
});
