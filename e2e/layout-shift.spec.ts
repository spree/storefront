import { expect, type Page, test } from "@playwright/test";
import { BASE_PATH, signUp, waitForHydration } from "./support";

/**
 * Pages hold the place of what loads after them, so nothing a shopper sees
 * moves: Speed Insights counts each such move as layout shift (CLS). Shifts
 * within half a second of a click or key press are expected and not counted,
 * as browsers do.
 */

/** Starts summing unexpected layout shifts on every page the test opens. */
async function recordLayoutShift(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const record = window as unknown as { __layoutShift: number };
    record.__layoutShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) record.__layoutShift += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

function layoutShift(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __layoutShift: number }).__layoutShift,
  );
}

test("scrolling a listing loads more products without moving the page", async ({
  page,
}) => {
  await recordLayoutShift(page);
  await page.goto(`${BASE_PATH}/products`);
  const count = page.getByText(/^Showing \d+ of \d+ products$/);
  await waitForHydration(count);

  const total = Number((await count.textContent())?.match(/of (\d+)/)?.[1]);
  const shown = () =>
    count
      .textContent()
      .then((text) => Number(text?.match(/Showing (\d+)/)?.[1]));
  const firstPage = await shown();
  test.skip(
    firstPage >= total,
    "The catalog fits on one page, so nothing loads on scroll",
  );

  // Scrolling to the bottom brings the next page into the placeholders
  // already holding its place, not in above the count the shopper sees.
  // Scrolled a screen at a time, as a shopper does, until two more pages have
  // come in.
  const target = Math.min(total, firstPage * 3);
  for (let step = 0; step < 60 && (await shown()) < target; step++) {
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(500);
  }
  expect(await shown()).toBeGreaterThan(firstPage);
  await page.waitForTimeout(1_000);

  expect(await layoutShift(page)).toBeLessThan(0.1);
});

test("account pages keep their frame while each section loads", async ({
  page,
}) => {
  await signUp(page);
  await recordLayoutShift(page);
  await page.goto(BASE_PATH);

  const account = page.getByRole("link", { name: "Account" }).first();
  await waitForHydration(account);
  await account.click();
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });

  const menu = page.getByRole("navigation", { name: "My Account" });
  for (const [section, path] of [
    ["Orders", "orders"],
    ["Profile", "profile"],
    ["Addresses", "addresses"],
  ]) {
    await menu.getByRole("link", { name: section }).click();
    // The previous section's heading stays until the navigation lands.
    await expect(page).toHaveURL(new RegExp(`/account/${path}$`), {
      timeout: 30_000,
    });
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toBeVisible({ timeout: 30_000 });
    // Past the half second after the click, when a shift counts again.
    await page.waitForTimeout(1_000);
  }

  // The frame is a screen tall, so the footer starts below the fold.
  const footer = page.getByRole("contentinfo");
  const viewport = page.viewportSize();
  expect((await footer.boundingBox())?.y).toBeGreaterThanOrEqual(
    viewport?.height ?? 0,
  );
  expect(await layoutShift(page)).toBeLessThan(0.1);
});
