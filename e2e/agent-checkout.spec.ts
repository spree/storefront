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

/** Opens the checkout link in a browser of its own, as the shopper would. */
async function openLink(browser: Browser, link: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  return page;
}

test.describe("an agent's checkout link", () => {
  test("shows the cart, hands it over on Continue, and stops working after", async ({
    page,
    browser,
  }) => {
    // The agent's side: a guest cart with an item in it.
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    await addToCart(page, name);
    const cookies = await page.context().cookies();
    const id = cookies.find((c) => c.name === "_spree_cart_token_id")?.value;
    const token = cookies.find((c) => c.name === "_spree_cart_token")?.value;
    expect(id && token).toBeTruthy();
    test.skip(
      !(await backendReplacesCartTokens(page, id ?? "")),
      "The Spree image has no cart token replacement (Spree 6.2) yet.",
    );
    const link = `${BASE_PATH}/cart/resume?${new URLSearchParams({ id: id ?? "", token: token ?? "" })}`;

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
});
