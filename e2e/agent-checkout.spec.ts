import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  openFirstProduct,
  waitForHydration,
} from "./support";

/**
 * Whether the Spree backend replaces cart tokens (Spree 6.2). A request with
 * no token reaches the route and is refused; an older Spree has no route.
 */
async function backendReplacesCartTokens(
  page: Page,
  cartId: string,
): Promise<boolean> {
  const response = await page.request.patch(
    `${process.env.SPREE_API_URL}/api/v3/store/carts/${cartId}/token`,
    {
      headers: { "X-Spree-Api-Key": process.env.SPREE_PUBLISHABLE_KEY ?? "" },
    },
  );
  return response.status() !== 404;
}

/** The checkout link to the cart this page's browser holds, as an agent gives it. */
async function checkoutLink(page: Page): Promise<{ id: string; link: string }> {
  const cookies = await page.context().cookies();
  const id = cookies.find((c) => c.name === "_spree_cart_token_id")?.value;
  const token = cookies.find((c) => c.name === "_spree_cart_token")?.value;
  if (!id || !token) throw new Error("The browser holds no cart.");
  return {
    id,
    link: `${BASE_PATH}/cart/resume?${new URLSearchParams({ id, token })}`,
  };
}

/** Opens the checkout link in a browser of its own, as the shopper would. */
async function openLink(browser: Browser, link: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  return page;
}

test.describe("an agent's checkout link", () => {
  test("warns a shopper whose own cart it would replace", async ({
    page,
    browser,
  }) => {
    await addToCart(
      page,
      await openFirstProduct(page, `${BASE_PATH}/products`),
    );
    const { link } = await checkoutLink(page);
    const warning = "You already have items in your cart.";

    const newShopper = await openLink(browser, link);
    await expect(
      newShopper.getByRole("button", { name: "Continue to checkout" }),
    ).toBeEnabled({ timeout: 30_000 });
    await expect(newShopper.getByText(warning)).toBeHidden();

    const shopper = await (await browser.newContext()).newPage();
    await addToCart(
      shopper,
      await openFirstProduct(shopper, `${BASE_PATH}/products`),
    );
    await shopper.goto(link);
    await expect(shopper.getByText(warning)).toBeVisible({ timeout: 30_000 });
  });

  test("shows the cart, hands it over on Continue, and stops working after", async ({
    page,
    browser,
  }) => {
    // The agent's side: a guest cart with an item in it.
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    await addToCart(page, name);
    const { id, link } = await checkoutLink(page);
    test.skip(
      !(await backendReplacesCartTokens(page, id)),
      "The Spree image has no cart token replacement (Spree 6.2) yet.",
    );

    // Opening the link, as a link preview does, uses nothing up.
    const preview = await openLink(browser, link);
    await expect(
      preview.getByRole("heading", { name: "Your cart is ready" }),
    ).toBeVisible({ timeout: 30_000 });
    await preview.context().close();

    const shopper = await openLink(browser, link);
    await expect(
      shopper.getByRole("heading", { name: "Your cart is ready" }),
    ).toBeVisible({ timeout: 30_000 });
    // The token leaves the address bar once read.
    await expect(shopper).not.toHaveURL(/token=/);
    const continueButton = shopper.getByRole("button", {
      name: "Continue to checkout",
    });
    await waitForHydration(continueButton);
    await continueButton.click();
    await expect(shopper).toHaveURL(new RegExp(`/checkout/${id}$`), {
      timeout: 30_000,
    });

    // The link, and the agent's copy of the token, no longer open the cart.
    const later = await openLink(browser, link);
    await expect(
      later.getByRole("heading", { name: "This link no longer works" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("opens checkout in the market the agent built the cart for", async ({
    page,
    browser,
  }) => {
    // The agent's side: a cart for New Zealand.
    await addToCart(page, await openFirstProduct(page, "/nz/en/products"));
    // The link opens under the store's default country.
    const { id, link } = await checkoutLink(page);
    test.skip(
      !(await backendReplacesCartTokens(page, id)),
      "The Spree image has no cart token replacement (Spree 6.2) yet.",
    );

    const shopper = await openLink(browser, link);
    const continueButton = shopper.getByRole("button", {
      name: "Continue to checkout",
    });
    await waitForHydration(continueButton);
    await continueButton.click();
    await expect(shopper).toHaveURL(new RegExp(`/nz/en/checkout/${id}$`), {
      timeout: 30_000,
    });

    // The address form takes an address in the cart's market.
    const country = shopper.getByLabel(/country/i);
    await expect(country).toBeVisible({ timeout: 30_000 });
    await country.selectOption({ label: "New Zealand" });
    await expect(country).toHaveValue("NZ");
  });
});
