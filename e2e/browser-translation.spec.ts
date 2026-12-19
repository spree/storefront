import { expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  openFirstProduct,
  waitForHydration,
} from "./support";

/**
 * Does to the page what Google Translate does: every text node in the page is
 * swapped for `<font style="vertical-align: inherit"><font …>translation</font></font>`,
 * and the root element is marked as translated. React keeps pointing at the
 * original, now detached, text nodes.
 */
async function translatePage(page: Page) {
  await page.evaluate(() => {
    document.documentElement.classList.add("translated-ltr");
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const texts: Text[] = [];
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      const parent = text.parentElement;
      if (
        parent &&
        !parent.closest("font, script, style") &&
        text.nodeValue?.trim()
      )
        texts.push(text);
    }
    for (const text of texts) {
      const outer = document.createElement("font");
      const inner = document.createElement("font");
      outer.style.verticalAlign = "inherit";
      inner.style.verticalAlign = "inherit";
      inner.textContent = `«${text.nodeValue}»`;
      outer.appendChild(inner);
      text.parentNode?.insertBefore(outer, text);
      text.parentNode?.removeChild(text);
    }
  });
}

test.describe("browser translation", () => {
  // Sentry STOREFRONT-F: with the page translated by Google Translate, the
  // next render that removed one of React's text nodes threw "Failed to
  // execute 'removeChild' on 'Node'" and took the shopper to the error page.
  test("the cart keeps working while the browser translates it", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    await addToCart(page, name);

    await page.goto(`${BASE_PATH}/cart`);
    const main = page.getByRole("main");
    // Found by attributes from here on: a translator rewrites text, not markup.
    const increase = main.getByRole("button", { name: "Increase quantity" });
    await waitForHydration(increase);
    const quantity = main.getByRole("textbox", { name: "Quantity" });

    // Changing the quantity re-renders the translated totals in place.
    await translatePage(page);
    await increase.click();
    await expect(quantity).toHaveValue("2", { timeout: 30_000 });

    // Removing the item unmounts the translated line and summary.
    await translatePage(page);
    await main.getByRole("button", { name: `Remove ${name}` }).click();
    await expect(
      page.getByRole("heading", { name: "Your cart is empty" }),
    ).toBeVisible({ timeout: 30_000 });

    await expect(
      page.getByRole("heading", { name: "Something went wrong" }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
