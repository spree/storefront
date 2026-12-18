import { expect, type Page, test } from "@playwright/test";
import {
  addToCart,
  BASE_PATH,
  openFirstProduct,
  waitForHydration,
} from "./support";

test.describe("product page", () => {
  test("shows the product's price, availability and details", async ({
    page,
  }) => {
    await openFirstProduct(page, `${BASE_PATH}/products`);

    await expect(page.getByText(/\$\d/).first()).toBeVisible();
    await expect(page.getByText(/in stock/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toBeVisible();
  });

  test("the image zoom keeps its size between images and closes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // scripts/e2e/bootstrap-spree.sh gives this product two images.
    await page.goto(`${BASE_PATH}/products/e2e-two-option-tee`);

    // The mobile carousel's image buttons are in the page too, hidden.
    await page
      .locator("main button.cursor-zoom-in")
      .filter({ visible: true })
      .first()
      .click();
    const zoom = page.getByRole("dialog", { name: "Open image zoom" });
    await expect(zoom).toBeVisible();

    const close = zoom.getByRole("button", { name: "Close lightbox" });
    await expect(close).toBeInViewport({ ratio: 1 });

    const next = zoom.getByRole("button", { name: "Next image" });
    await expect(next).toBeInViewport({ ratio: 1 });
    const image = zoom.locator("img:visible").last();
    const before = await image.boundingBox();
    await next.click();
    await expect(
      zoom.getByRole("button", { name: "Previous image" }),
    ).toBeInViewport({ ratio: 1 });
    // The image fills a fixed box, so a smaller file can't shrink it.
    expect(await image.boundingBox()).toEqual(before);

    await close.click();
    await expect(zoom).toBeHidden();
  });

  test("adds the chosen quantity to the cart", async ({ page }) => {
    const name = await openFirstProduct(page, `${BASE_PATH}/products`);
    const quantity = page.getByRole("textbox", { name: "Quantity" });
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await expect(quantity).toHaveValue("2");

    const drawer = await addToCart(page, name);
    await expect(drawer.getByRole("textbox", { name: "Quantity" })).toHaveValue(
      "2",
    );
    await expect(
      drawer.getByRole("heading", { name: /2 items/ }),
    ).toBeVisible();
  });
});

// Created by scripts/e2e/bootstrap-spree.sh with Color and Size assigned, but
// variants in S and M only.
test("the variant picker leaves out an option no variant uses", async ({
  page,
}) => {
  await page.goto(`${BASE_PATH}/products/e2e-size-only-tee`);
  const main = page.getByRole("main");
  await expect(main.getByRole("group", { name: /^Size/ })).toBeVisible({
    timeout: 30_000,
  });
  await expect(main.getByRole("group", { name: /^Color/ })).toHaveCount(0);
});

// Created by scripts/e2e/bootstrap-spree.sh: black in S, M and L, red in S and
// M only. Everything is $20 except red M, on sale at $15 instead of $25, and
// black L is sold out.
test.describe("product page with color and size options", () => {
  const name = "E2E Two-Option Tee";

  function detail(page: Page, term: string) {
    return page
      .getByRole("main")
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator("xpath=following-sibling::*[1]");
  }

  // A sold-out size carries "(Out of stock)" in its name.
  function size(page: Page, label: string) {
    return page
      .getByRole("main")
      .getByRole("button", { name: new RegExp(`^${label}\\b`) });
  }

  test.beforeEach(async ({ page }) => {
    await page.goto(`${BASE_PATH}/products/e2e-two-option-tee`);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({
      timeout: 30_000,
    });
    await waitForHydration(size(page, "M"));
    // Details is a disclosure; open it if it starts closed.
    const details = page
      .getByRole("main")
      .getByRole("button", { name: "Details", exact: true });
    if ((await details.getAttribute("aria-expanded")) === "false") {
      await details.click();
    }
    await expect(detail(page, "Options")).toHaveText("Color: Black, Size: S");
  });

  test("picking a color and a size adds that combination to the cart", async ({
    page,
  }) => {
    await expect(size(page, "L")).toBeEnabled();

    await page.getByRole("main").getByTitle("Red", { exact: true }).click();
    await expect(detail(page, "Options")).toHaveText("Color: Red, Size: S", {
      timeout: 30_000,
    });
    await expect(detail(page, "SKU")).toHaveText("E2E-TEE-RED-S");
    // Red does not come in L.
    await expect(size(page, "L")).toBeDisabled();

    await size(page, "M").click();
    await expect(detail(page, "Options")).toHaveText("Color: Red, Size: M");
    await expect(detail(page, "SKU")).toHaveText("E2E-TEE-RED-M");

    const drawer = await addToCart(page, name);
    // The drawer lists the line's option values, not their names.
    await expect(drawer.getByText("Red", { exact: true })).toBeVisible();
    await expect(drawer.getByText("M", { exact: true })).toBeVisible();
  });

  test("a discounted variant shows its sale price, and the cart charges it", async ({
    page,
  }) => {
    const main = page.getByRole("main");
    await expect(main.getByText("$20.00", { exact: true })).toBeVisible();
    await expect(main.getByText("Sale", { exact: true })).toBeHidden();

    await main.getByTitle("Red", { exact: true }).click();
    await size(page, "M").click();
    await expect(detail(page, "Options")).toHaveText("Color: Red, Size: M", {
      timeout: 30_000,
    });
    await expect(main.getByText("$15.00", { exact: true })).toBeVisible();
    await expect(main.getByText("$25.00", { exact: true })).toBeVisible();
    await expect(main.getByText("Sale", { exact: true })).toBeVisible();

    await size(page, "S").click();
    await expect(main.getByText("$20.00", { exact: true })).toBeVisible();
    await expect(main.getByText("Sale", { exact: true })).toBeHidden();
    await expect(main.getByText("$25.00", { exact: true })).toBeHidden();

    await size(page, "M").click();
    const drawer = await addToCart(page, name);
    await expect(drawer.getByText("$15.00").first()).toBeVisible();
  });

  test("a sold-out variant can be picked but not added to the cart", async ({
    page,
  }) => {
    const main = page.getByRole("main");
    const addButton = main.getByRole("button", { name: /add to cart/i });
    await expect(addButton).toBeEnabled();
    await expect(size(page, "L")).toHaveText(/out of stock/i);
    await expect(size(page, "M")).not.toHaveText(/out of stock/i);

    await size(page, "L").click();
    await expect(detail(page, "Options")).toHaveText("Color: Black, Size: L", {
      timeout: 30_000,
    });
    await expect(main.getByText("Out of Stock", { exact: true })).toHaveCount(
      2,
    );
    await expect(
      main.getByRole("button", { name: "Out of Stock", exact: true }),
    ).toBeDisabled();
    await expect(addButton).toBeHidden();
    // Red does not come in L, so it cannot be combined with this size.
    await expect(main.getByTitle("Red", { exact: true })).toBeDisabled();

    await size(page, "M").click();
    await expect(main.getByText("In Stock", { exact: true })).toBeVisible();
    await expect(addButton).toBeEnabled();
  });
});
