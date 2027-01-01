import { expect, type Page, test } from "@playwright/test";
import { BASE_PATH, signUp, waitForHydration } from "./support";

/** The other specs start with a refusal; these shoppers have not chosen yet. */
test.use({ storageState: { cookies: [], origins: [] } });

const VENDORS = /google|gstatic|doubleclick|klaviyo/;

/** Answers for the vendors, so no test contacts them, and lists the requests. */
async function interceptVendors(page: Page): Promise<string[]> {
  const requests: string[] = [];
  await page.context().route(
    (url) => VENDORS.test(url.hostname),
    (route) => {
      requests.push(new URL(route.request().url()).hostname);
      return route.fulfill({ contentType: "text/javascript", body: "" });
    },
  );
  return requests;
}

const settings = (page: Page) =>
  page.getByRole("button", { name: "Cookie settings" });
const banner = (page: Page) => page.getByRole("region", { name: "Cookies" });

async function openHome(page: Page) {
  await page.goto(BASE_PATH);
  await waitForHydration(settings(page));
}

async function choose(page: Page, choice: string) {
  await banner(page).getByRole("button", { name: choice }).click();
  await expect(banner(page)).toBeHidden();
}

test("contacts no vendor before a choice or after a refusal", async ({
  page,
}) => {
  const requests = await interceptVendors(page);
  const response = await page.goto(BASE_PATH);
  expect(await response?.text()).not.toMatch(/googletagmanager|klaviyo\.com/);
  await expect(banner(page)).toBeVisible();

  await choose(page, "Reject all");
  await page.reload();
  await waitForHydration(settings(page));
  await expect(banner(page)).toBeHidden();

  expect(requests).toEqual([]);
});

test("loads the allowed vendor at once, and drops it after a withdrawal", async ({
  page,
  context,
}) => {
  const requests = await interceptVendors(page);
  await openHome(page);
  await banner(page).getByRole("checkbox", { name: "Analytics" }).click();
  await choose(page, "Save choices");
  await expect.poll(() => requests).toEqual(["www.googletagmanager.com"]);

  // A second tab follows the choice made in the first.
  const otherTab = await context.newPage();
  await openHome(otherTab);
  await expect.poll(() => requests).toHaveLength(2);
  await context.addCookies([
    { name: "_ga", value: "GA1.1.1.1", domain: "localhost", path: "/" },
  ]);

  const reloads = Promise.all([
    page.waitForEvent("load"),
    otherTab.waitForEvent("load"),
  ]);
  await settings(page).click();
  await expect(
    banner(page).getByRole("checkbox", { name: "Analytics" }),
  ).toBeChecked();
  await banner(page).getByRole("button", { name: "Reject all" }).click();
  await reloads;

  for (const tab of [page, otherTab]) {
    await waitForHydration(settings(tab));
    await expect(banner(tab)).toBeHidden();
    await expect(tab.locator('script[src*="googletagmanager"]')).toHaveCount(0);
  }
  expect(requests).toHaveLength(2);
  const names = (await context.cookies()).map(({ name }) => name);
  expect(names).not.toContain("_ga");
});

test("identifies a signed-in shopper once they allow marketing", async ({
  page,
}) => {
  const requests = await interceptVendors(page);
  await openHome(page);
  await choose(page, "Reject all");
  const { email } = await signUp(page);
  expect(requests).toEqual([]);

  await settings(page).click();
  await choose(page, "Accept all");

  // Klaviyo's script is stubbed, so the calls stay in the queue it would run.
  const identified = () =>
    page.evaluate(() => {
      const { _klOnsite: calls = [] } = window as unknown as {
        _klOnsite?: [string, { email?: string }][];
      };
      return calls
        .filter(([method]) => method === "identify")
        .map(([, properties]) => properties.email);
    });
  await expect.poll(identified).toEqual([email]);
});
