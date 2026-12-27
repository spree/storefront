import {
  expect,
  type Locator,
  type Page,
  type Request,
  test,
} from "@playwright/test";

/** A product scripts/e2e/bootstrap-spree.sh gives two images. */
const TWO_IMAGE_PRODUCT = "E2E Two-Option Tee";

import {
  BASE_PATH,
  openCategoryFromMenu,
  openFirstCategory,
  openFirstProduct,
  signUp,
  waitForHydration,
} from "./support";

function productNames(page: Page) {
  return page
    .getByRole("main")
    .getByRole("heading", { level: 3 })
    .allTextContents();
}

test.describe("home page", () => {
  test("shows product shelves that open their product page", async ({
    page,
  }) => {
    await page.goto(BASE_PATH);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // A shelf per collection, or the featured products when no collection
    // has products; both render as a .featured-products section.
    await expect(
      page.locator("section.featured-products").getByRole("heading").first(),
    ).toBeVisible();

    await openFirstProduct(page, BASE_PATH);
  });

  test("shelf cards show colour swatches like the listing's", async ({
    page,
  }) => {
    await page.goto(BASE_PATH);
    const shelf = page.locator("section.featured-products").first();
    await shelf.scrollIntoViewIfNeeded();
    // Any card with colour variants shows its swatches, as on the PLP.
    await expect(
      shelf.locator("article fieldset button").first(),
    ).toBeVisible();
  });

  test("the hero's text and link fit above the fold on a laptop", async ({
    page,
  }) => {
    // A 13-inch laptop's browser window, once the browser's own bars are off.
    await page.setViewportSize({ width: 1440, height: 780 });
    await page.goto(BASE_PATH);

    const hero = page.locator("section", {
      has: page.getByRole("heading", { level: 1 }),
    });
    await expect(hero.getByRole("heading", { level: 1 })).toBeInViewport({
      ratio: 1,
    });
    await expect(hero.getByRole("link").first()).toBeInViewport({ ratio: 1 });
  });
});

test.describe("header navigation", () => {
  test.describe("below the xl breakpoint", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the header menu opens a category", async ({ page }) => {
      await openCategoryFromMenu(page);
    });
  });

  test("the desktop navigation lists the top-level categories", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(BASE_PATH);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav).toBeVisible();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();

    const link = nav.getByRole("link").first();
    const name = (await link.textContent())?.trim() ?? "";
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({
      timeout: 30_000,
    });
  });
});

test.describe("category page", () => {
  test("lists the category's products with a count and breadcrumb", async ({
    page,
  }) => {
    const name = await openFirstCategory(page);
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(breadcrumb.getByRole("link", { name: "Home" })).toBeVisible();
    await expect(breadcrumb.getByText(name)).toBeVisible();
    // The count shows beside the title, for screen readers as "N products",
    // and again under the grid; it briefly renders twice while streaming.
    await expect(
      page
        .getByText(/\d+ products?/)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    expect((await productNames(page)).length).toBeGreaterThan(0);
  });

  test("a subcategory narrows the listing", async ({ page }) => {
    const parent = await openFirstCategory(page);
    const subcategory = page
      .getByRole("main")
      .getByRole("link")
      .filter({ hasNot: page.getByRole("heading") })
      // The current category's own "All products" tab is not a subcategory.
      .and(page.locator('a[href*="/c/"]:not([aria-current])'))
      .first();
    await waitForHydration(subcategory);
    const name = (await subcategory.textContent())?.trim() ?? "";
    await subcategory.click();

    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: parent }),
    ).toBeVisible();
  });

  test("sorts products by name", async ({ page }) => {
    await openFirstCategory(page);
    const sort = page.getByRole("button", { name: "Sort" });
    await waitForHydration(sort);
    await sort.click();
    await page.getByRole("menuitemradio", { name: "Name (A-Z)" }).click();

    await expect(page).toHaveURL(/sort=/, { timeout: 30_000 });
    await expect
      .poll(async () => {
        const names = await productNames(page);
        const sorted = [...names].sort((a, b) =>
          a.localeCompare(b, "en", { sensitivity: "base" }),
        );
        return names.length > 1 && names.join("|") === sorted.join("|");
      })
      .toBe(true);
  });

  test("a product card opens its product page", async ({ page }) => {
    await openFirstCategory(page);
    await openFirstProduct(page, page.url());
  });

  test("hovering a product card shows its next image", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // The bootstrap gives this product two images; the sample catalog's
    // products may have none.
    await page.goto(
      `${BASE_PATH}/products?q=${encodeURIComponent(TWO_IMAGE_PRODUCT)}`,
    );
    const card = page
      .getByRole("main")
      .locator("article")
      .filter({ hasText: TWO_IMAGE_PRODUCT })
      .first();
    const hoverImage = card.locator("[aria-hidden='true']:has(img)");
    await expect(hoverImage).toHaveCSS("opacity", "0");

    // The card's stretched link covers the image, as it does for a shopper.
    const box = await card.locator("img").first().boundingBox();
    if (!box) throw new Error("the card has no image");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(hoverImage).toHaveCSS("opacity", "1");

    await page.mouse.move(0, 0);
    await expect(hoverImage).toHaveCSS("opacity", "0");
  });
});

test.describe("region and language", () => {
  test("the header control opens a dropdown below it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE_PATH);

    const trigger = page
      .getByRole("banner")
      .getByRole("button", { name: "Region and language" });
    await waitForHydration(trigger);
    await trigger.click();

    const dropdown = page.getByRole("dialog", { name: "Region and language" });
    await expect(dropdown.getByLabel("Region")).toBeVisible();
    await expect(dropdown.getByLabel("Language")).toBeVisible();
    // Anchored under its trigger, not centred on the page.
    const triggerBox = await trigger.boundingBox();
    const dropdownBox = await dropdown.boundingBox();
    expect(dropdownBox?.y).toBeGreaterThanOrEqual(
      (triggerBox?.y ?? 0) + (triggerBox?.height ?? 0),
    );

    await page.keyboard.press("Escape");
    await expect(dropdown).toBeHidden();
  });
});

test("the listing's filter bar sticks below the header, not under it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE_PATH}/products`);
  const toolbar = page.locator("[data-product-listing-toolbar]");
  await expect(toolbar).toBeVisible({ timeout: 30_000 });

  await page.mouse.wheel(0, 1500);
  await expect
    .poll(async () => (await toolbar.boundingBox())?.y ?? -1)
    .toBeLessThan(400);

  const header = await page.locator("header").first().boundingBox();
  const bar = await toolbar.boundingBox();
  expect(bar?.y ?? 0).toBeGreaterThanOrEqual(
    Math.floor((header?.y ?? 0) + (header?.height ?? 0)),
  );
});

/**
 * Whether a request is a navigation's fetch of `path`'s server component
 * payload: not a full page load, and not a prefetch.
 */
function isPagePayloadRequest(request: Request, path: string): boolean {
  const headers = request.headers();
  return (
    headers.rsc === "1" &&
    !headers["next-router-prefetch"] &&
    new URL(request.url()).pathname === path
  );
}

/** Opens the first category in the desktop navigation, then goes home. */
async function visitCategoryAndReturnHome(page: Page): Promise<{
  link: Locator;
  path: string;
}> {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(BASE_PATH);
  const link = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link")
    .first();
  await waitForHydration(link);
  const name = (await link.textContent())?.trim() ?? "";
  const path = new URL(
    (await link.getAttribute("href")) ?? "",
    "http://localhost",
  ).pathname;
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({
    timeout: 30_000,
  });
  // The listing streams in after the heading; leave only once it has, so
  // the revisit has a fully loaded page to reuse.
  await expect(
    page.getByRole("main").getByRole("heading", { level: 3 }).first(),
  ).toBeVisible({ timeout: 30_000 });

  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Home" })
    .click();
  await expect(page).toHaveURL(new RegExp(`${BASE_PATH}/?$`));
  return { link, path };
}

test.describe("catalog revisits", () => {
  // Signed in, because a guest's revisit is already served from what the link
  // prefetched. A customer's listing depends on their session, so only the
  // page's own `unstable_dynamicStaleTime` keeps it.
  test("a signed-in shopper's category revisit reuses the loaded page", async ({
    page,
  }) => {
    await signUp(page);
    const { link, path } = await visitCategoryAndReturnHome(page);

    const refetches: string[] = [];
    page.on("request", (request) => {
      if (isPagePayloadRequest(request, path)) refetches.push(request.url());
    });
    // Records whether a loading skeleton (the only pulsing blocks in the
    // page's main content) is shown at any point during the navigation.
    await page.evaluate(() => {
      const w = window as unknown as { skeletonShown?: boolean };
      w.skeletonShown = false;
      new MutationObserver(() => {
        if (document.querySelector("main .animate-pulse")) {
          w.skeletonShown = true;
        }
      }).observe(document.body, { childList: true, subtree: true });
    });
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(
      page.getByRole("main").getByRole("heading").first(),
    ).toBeVisible();

    expect(refetches).toEqual([]);
    expect(
      await page.evaluate(
        () => (window as unknown as { skeletonShown?: boolean }).skeletonShown,
      ),
    ).toBe(false);
  });

  test("signing in in another tab drops this tab's cached pages", async ({
    context,
  }) => {
    // Loaded as a guest.
    const page = await context.newPage();
    const { link, path } = await visitCategoryAndReturnHome(page);

    // Signing up signs the new customer in.
    const accountTab = await context.newPage();
    await signUp(accountTab);

    // The category loaded as a guest is not reused for the customer.
    const refetch = page.waitForRequest(
      (request) => isPagePayloadRequest(request, path),
      { timeout: 30_000 },
    );
    await link.click();
    await refetch;
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });

  test("signing out in another tab drops this tab's cached pages", async ({
    context,
  }) => {
    const accountTab = await context.newPage();
    await signUp(accountTab);

    const page = await context.newPage();
    const { link, path } = await visitCategoryAndReturnHome(page);

    const signOut = accountTab.getByRole("button", { name: "Sign Out" });
    await waitForHydration(signOut);
    await signOut.click();
    await expect(
      accountTab.getByRole("button", { name: "Sign In" }),
    ).toBeVisible({ timeout: 30_000 });

    // The category loaded while signed in is not reused for the guest.
    const refetch = page.waitForRequest(
      (request) => isPagePayloadRequest(request, path),
      { timeout: 30_000 },
    );
    await link.click();
    await refetch;
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  });
});
